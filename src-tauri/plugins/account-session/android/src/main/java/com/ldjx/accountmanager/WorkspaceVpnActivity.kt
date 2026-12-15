// Copyright 2026 Alief Neutron. Licensed under Apache-2.0.
package com.ldjx.accountmanager

import android.Manifest
import android.content.Intent
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.view.View
import androidx.appcompat.app.AppCompatDelegate
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.VpnService
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.OpenableColumns
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.net.URL
import javax.net.ssl.HttpsURLConnection

class WorkspaceVpnActivity : AppCompatActivity() {
    private lateinit var statusView: TextView
    private lateinit var labelView: TextView
    private lateinit var ipView: TextView
    private lateinit var importButton: Button
    private lateinit var syncButton: Button
    private lateinit var connectButton: Button
    private lateinit var disconnectButton: Button
    private lateinit var checkButton: Button
    private val handler = Handler(Looper.getMainLooper())
    private var label = "Belum ada konfigurasi."
    private var checking = false
    private var importing = false
    private val ticker = object : Runnable {
        override fun run() { refresh(); handler.postDelayed(this, 1000) }
    }
    private val consent = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode == RESULT_OK) startTunnel()
        else { WorkspaceVpnRuntime.failure = "Izin VPN dibatalkan. Koneksi tidak diaktifkan."; refresh() }
    }
    private val notificationPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) {
        requestVpnConsent()
    }
    private val picker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) return@registerForActivityResult
        importing = true
        refresh()
        WorkspaceVpnRuntime.worker.execute {
            try {
                val importedLabel = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
                    if (it.moveToFirst()) it.getString(0) else null
                }?.take(120) ?: "WireGuard.conf"
                val bytes = contentResolver.openInputStream(uri)?.use { stream ->
                    val buffer = ByteArray(WorkspaceVpnConfig.MAX_BYTES + 1)
                    var used = 0
                    while (used < buffer.size) {
                        val n = stream.read(buffer, used, buffer.size - used)
                        if (n < 0) break
                        used += n
                    }
                    buffer.copyOf(used)
                } ?: error("File tidak dapat dibaca.")
                WorkspaceVpnConfig.parse(bytes, packageName)
                WorkspaceVpnStore.save(applicationContext, bytes, importedLabel)
                runOnUiThread {
                    label = importedLabel
                    WorkspaceVpnRuntime.failure = null
                    WorkspaceVpnRuntime.status = "Konfigurasi tersimpan terenkripsi. Belum terhubung."
                    importing = false
                    refresh()
                }
            } catch (e: Exception) {
                runOnUiThread {
                    WorkspaceVpnRuntime.failure = if (e is IllegalArgumentException) e.message
                        else "Impor gagal. Periksa file .conf dan coba lagi."
                    importing = false
                    refresh()
                }
            }
        }
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        val systemDark = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
        val dark = getSharedPreferences("workspace_ui", 0).getBoolean("dark", systemDark)
        setTheme(androidx.appcompat.R.style.Theme_AppCompat_DayNight_NoActionBar)
        delegate.localNightMode = if (dark) AppCompatDelegate.MODE_NIGHT_YES else AppCompatDelegate.MODE_NIGHT_NO
        super.onCreate(savedInstanceState)
        val background = Color.parseColor(if (dark) "#130F1D" else "#F7F3FC")
        val foreground = Color.parseColor(if (dark) "#F5EFFF" else "#241A37")
        window.setBackgroundDrawable(ColorDrawable(background))
        window.statusBarColor = background
        window.navigationBarColor = background
        window.decorView.systemUiVisibility = if (dark) 0 else View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        title = "VPN WireGuard"
        val spacing = (16 * resources.displayMetrics.density).toInt()
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(spacing, spacing, spacing, spacing)
        }
        fun text(value: String, size: Float = 16f): TextView = TextView(this).apply {
            text = value; textSize = size; setTextColor(foreground); setPadding(0, spacing / 2, 0, spacing / 2)
            layout.addView(this, LinearLayout.LayoutParams(-1, -2))
        }
        fun button(value: String, action: () -> Unit): Button = Button(this).apply {
            text = value; isAllCaps = false
            setTextColor(ColorStateList(arrayOf(intArrayOf(android.R.attr.state_enabled), intArrayOf()), intArrayOf(Color.WHITE, Color.parseColor(if (dark) "#A392B7" else "#786886"))))
            backgroundTintList = ColorStateList(arrayOf(intArrayOf(android.R.attr.state_enabled), intArrayOf()), intArrayOf(Color.parseColor("#7134CD"), Color.parseColor(if (dark) "#302140" else "#E6DDEF")))
            setOnClickListener { action() }
            layout.addView(this, LinearLayout.LayoutParams(-1, -2))
        }
        text("Muse Workspace", 23f)
        text("Created by Alief Neutron", 13f)
        text("VPN WireGuard", 19f)
        text("Impor konfigurasi WireGuard resmi dari akun Proton VPN milikmu. Aplikasi ini adalah klien mandiri dan tidak berafiliasi dengan Proton.")
        text("Sinkron langsung: buka Proton di aplikasi ini, login atau daftar gratis, lalu Downloads → WireGuard configuration. Beri nama, pilih Android dan server US gratis yang tersedia → Create → Download. File .conf langsung divalidasi dan disimpan terenkripsi, kemudian kamu kembali ke layar ini.")
        syncButton = button("Daftar / Login Proton · Sinkron otomatis") {
            startActivity(Intent(this, WorkspaceProtonActivity::class.java))
        }
        labelView = text(label)
        statusView = text(WorkspaceVpnRuntime.status)
        ipView = text(WorkspaceVpnRuntime.ipResult)
        importButton = button("Impor file .conf") { picker.launch(arrayOf("*/*")) }
        connectButton = button("Hubungkan VPN") {
            if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
            else requestVpnConsent()
        }
        disconnectButton = button("Putuskan VPN") {
            startService(Intent(this, WorkspaceVpnService::class.java).setAction(WorkspaceVpnService.STOP))
        }
        checkButton = button("Cek IP dan negara VPN") { checkIp() }
        text("Cek IP memakai HTTPS ke api.country.is melalui koneksi aplikasi, bukan proxy per akun. Layanan tersebut menerima IP publik koneksi ini. Hasil cek bukan jaminan akses regional Muse.")
        text("Satu tunnel melayani semua slot dalam APK ini. Kosongkan proxy akun agar trafik mengikuti VPN. Aplikasi lain di HP tidak masuk tunnel ini. Menghubungkan akan menggantikan VPN lain yang aktif.")
        text("Jika tunnel aktif tetapi cek IP gagal, koneksi belum terverifikasi. Saat VPN dihentikan atau dicabut Android, koneksi dapat kembali ke jaringan biasa; versi uji ini belum menyediakan kill switch permanen.")
        button("Kembali ke Muse Workspace") { finish() }
        setContentView(ScrollView(this).apply { setBackgroundColor(background); addView(layout, ViewGroup.LayoutParams(-1, -2)) })
    }
    private fun requestVpnConsent() {
        WorkspaceVpnRuntime.failure = null
        if (!WorkspaceVpnStore.exists(this)) { WorkspaceVpnRuntime.failure = "Impor file konfigurasi terlebih dahulu."; refresh(); return }
        val intent = VpnService.prepare(this)
        if (intent != null) consent.launch(intent) else startTunnel()
    }
    private fun startTunnel() {
        try { ContextCompat.startForegroundService(this, Intent(this, WorkspaceVpnService::class.java)) }
        catch (_: Exception) { WorkspaceVpnRuntime.failure = "Layanan VPN tidak dapat dimulai. Coba lagi saat aplikasi terbuka." }
        refresh()
    }
    private fun checkIp() {
        if (checking || !WorkspaceVpnRuntime.up) return
        checking = true
        WorkspaceVpnRuntime.ipResult = "Memeriksa koneksi VPN…"
        refresh()
        WorkspaceVpnRuntime.worker.execute {
            var connection: HttpsURLConnection? = null
            try {
                val cm = getSystemService(ConnectivityManager::class.java)
                check(cm.getNetworkCapabilities(cm.activeNetwork)?.hasTransport(NetworkCapabilities.TRANSPORT_VPN) == true)
                check(WorkspaceVpnRuntime.up)
                connection = URL("https://api.country.is/").openConnection() as HttpsURLConnection
                connection!!.apply {
                    connectTimeout = 12000; readTimeout = 12000; useCaches = false; instanceFollowRedirects = false
                    setRequestProperty("Accept", "application/json")
                }
                check(connection!!.responseCode == 200)
                val raw = connection!!.inputStream.use { stream ->
                    val buffer = ByteArray(8193)
                    var used = 0
                    while (used < buffer.size) {
                        val n = stream.read(buffer, used, buffer.size - used)
                        if (n < 0) break
                        used += n
                    }
                    check(used <= 8192)
                    buffer.copyOf(used).toString(Charsets.UTF_8)
                }
                check(WorkspaceVpnRuntime.up && cm.getNetworkCapabilities(cm.activeNetwork)?.hasTransport(NetworkCapabilities.TRANSPORT_VPN) == true)
                val data = JSONObject(raw)
                val ip = data.getString("ip")
                val country = data.getString("country")
                check(ip.length <= 64 && ip.matches(Regex("[0-9a-fA-F:.]+")) && country.matches(Regex("[A-Z]{2}")))
                WorkspaceVpnRuntime.ipResult = "IP VPN: $ip\nNegara: $country" + if (country == "US") " · Amerika Serikat" else " · bukan Amerika Serikat"
                WorkspaceVpnRuntime.status = "Tunnel aktif; akses HTTPS berhasil diperiksa."
            } catch (_: Exception) {
                WorkspaceVpnRuntime.ipResult = "Cek IP gagal. Lokasi dan akses internet VPN belum terverifikasi."
            } finally {
                connection?.disconnect()
                runOnUiThread { checking = false; refresh() }
            }
        }
    }
    private fun refresh() {
        if (!::statusView.isInitialized || isFinishing || isDestroyed) return
        labelView.text = "Konfigurasi: $label"
        statusView.text = WorkspaceVpnRuntime.failure ?: WorkspaceVpnRuntime.status
        ipView.text = WorkspaceVpnRuntime.ipResult
        val busy = WorkspaceVpnRuntime.busy || importing || checking
        importButton.isEnabled = !busy && !WorkspaceVpnRuntime.up
        syncButton.isEnabled = !busy && !WorkspaceVpnRuntime.up
        connectButton.isEnabled = !busy && !WorkspaceVpnRuntime.up && WorkspaceVpnStore.exists(this)
        disconnectButton.isEnabled = !busy && WorkspaceVpnRuntime.up
        checkButton.isEnabled = !busy && WorkspaceVpnRuntime.up
    }
    override fun onResume() {
        super.onResume()
        handler.post(ticker)
        WorkspaceVpnRuntime.worker.execute {
            val savedLabel = runCatching { WorkspaceVpnStore.load(applicationContext).first }.getOrNull()
            runOnUiThread { if (savedLabel != null) label = savedLabel; refresh() }
        }
    }
    override fun onPause() { handler.removeCallbacks(ticker); super.onPause() }
}
