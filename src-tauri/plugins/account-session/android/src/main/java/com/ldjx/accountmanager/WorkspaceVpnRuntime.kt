// Copyright 2026 Alief Neutron. Licensed under Apache-2.0.
package com.ldjx.accountmanager

import android.content.Context
import android.os.Handler
import android.os.Looper
import com.wireguard.android.backend.GoBackend
import com.wireguard.android.backend.Tunnel
import java.util.concurrent.Executors

internal object WorkspaceVpnRuntime {
    val worker = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())
    @Volatile var busy = false
    @Volatile var up = false
    @Volatile var status = "VPN belum terhubung."
    @Volatile var ipResult = "IP dan negara belum diperiksa."
    @Volatile var failure: String? = null
    private var backend: GoBackend? = null
    private val tunnel = object : Tunnel {
        override fun getName() = "MuseWorkspace"
        override fun onStateChange(state: Tunnel.State) {
            up = state == Tunnel.State.UP
            ipResult = "IP dan negara belum diperiksa."
            if (!up) status = "VPN terputus."
            mainHandler.post { RecentAccountPages.clearAll() }
        }
    }
    fun connect(context: Context, complete: (Boolean) -> Unit) {
        if (busy || up) { complete(up); return }
        busy = true
        status = "Menghubungkan WireGuard…"
        failure = null
        worker.execute {
            try {
                val (_, bytes) = WorkspaceVpnStore.load(context)
                val config = WorkspaceVpnConfig.parse(bytes, context.packageName)
                val engine = backend ?: GoBackend(context.applicationContext).also { backend = it }
                engine.setState(tunnel, Tunnel.State.UP, config)
                status = "Terowongan aktif — koneksi internet belum diverifikasi."
                complete(true)
            } catch (_: Throwable) {
                runCatching { backend?.setState(tunnel, Tunnel.State.DOWN, null) }
                up = false
                failure = "VPN gagal diaktifkan. Periksa konfigurasi, izin VPN, dan koneksi jaringan."
                status = failure!!
                complete(false)
            } finally { busy = false }
        }
    }
    fun disconnect(complete: () -> Unit) {
        busy = true
        worker.execute {
            try { backend?.setState(tunnel, Tunnel.State.DOWN, null) }
            catch (_: Throwable) { failure = "VPN belum dapat dihentikan. Coba pengaturan VPN Android." }
            finally {
                up = backend?.getState(tunnel) == Tunnel.State.UP
                status = if (up) "VPN masih aktif." else "VPN terputus."
                ipResult = "IP dan negara belum diperiksa."
                busy = false
                complete()
            }
        }
    }
}
