// Copyright 2026 Alief Neutron. Apache-2.0.
package com.ldjx.accountmanager

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
import android.util.LruCache
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import kotlin.math.roundToInt

internal class WorkspaceSidebar(context: Context) : LinearLayout(context) {
    private val rows = LinearLayout(context).apply { orientation = VERTICAL }
    private val scroll = ScrollView(context).apply {
        isVerticalScrollBarEnabled = false
        addView(rows)
    }
    private val add = Button(context).apply {
        text = "+ Tambah akun"
        isAllCaps = false
        setTextColor(Color.WHITE)
        background = rounded(0xFF7131D6.toInt())
    }

    init {
        orientation = VERTICAL
        setPadding(dp(8), dp(8), dp(8), dp(8))
        addView(scroll, LayoutParams(-1, 0, 1f))
        addView(add, LayoutParams(-1, -2))
    }

    fun render(
        spec: AndroidAccountSessionSpec,
        vpnActive: Boolean,
        ready: Boolean,
        checking: Boolean,
        checkError: String?,
        onSwitch: (String) -> Unit,
        onCheck: () -> Unit,
        onProxyChange: (Boolean) -> Unit,
        onAdd: () -> Unit,
    ) {
        val dark = spec.workspaceDark
        val background = if (dark) 0xFF171A29.toInt() else 0xFFF4F1FF.toInt()
        val primaryText = if (dark) 0xFFF7F4FF.toInt() else 0xFF211536.toInt()
        val muted = if (dark) 0xFFC3BBD5.toInt() else 0xFF564866.toInt()
        val scrollY = scroll.scrollY
        setBackgroundColor(background)
        rows.removeAllViews()
        add.setOnClickListener { onAdd() }
        for (slot in spec.workspaceSlots) {
            val active = slot.uuid == spec.uuid
            val cardColor = when {
                active && dark -> 0xFF3E3167.toInt()
                active -> 0xFFE5D8FF.toInt()
                dark -> 0xFF262A3A.toInt()
                else -> Color.WHITE
            }
            val card = LinearLayout(context).apply {
                orientation = VERTICAL
                this.background = rounded(cardColor)
                setPadding(dp(9), dp(8), dp(9), dp(8))
            }
            val route = when {
                slot.proxyConfigured && slot.proxyEnabled -> "Proxy akun"
                slot.proxyConfigured && vpnActive -> "VPN · proxy nonaktif"
                slot.proxyConfigured -> "Langsung · proxy nonaktif"
                vpnActive -> "VPN"
                else -> "Jaringan biasa"
            }
            val select = label(slot.alias.ifBlank { "Muse" }, primaryText, 15f).apply {
                setTypeface(typeface, Typeface.BOLD)
                maxLines = 2
                ellipsize = TextUtils.TruncateAt.END
            }
            card.addView(select)
            card.addView(label(if (active) "$route · Aktif" else route, muted, 12f))
            val last = recentIps.get(slot.uuid)
            val detail = when {
                active && checking -> "Memeriksa IP…"
                active && checkError != null -> checkError
                last != null -> "Terakhir · ${last.country}\n${last.ip}"
                else -> "IP belum dicek"
            }
            card.addView(label(detail, muted, 12f))
            if (active) {
                if (slot.proxyConfigured) {
                    card.addView(Button(context).apply {
                        text = if (slot.proxyEnabled) "Matikan proxy" else "Aktifkan proxy"
                        isAllCaps = false
                        textSize = 12f
                        setOnClickListener { onProxyChange(!slot.proxyEnabled) }
                    }, LayoutParams(-1, -2))
                }
                card.addView(Button(context).apply {
                    text = "Cek IP"
                    isAllCaps = false
                    textSize = 12f
                    gravity = Gravity.CENTER
                    isEnabled = ready && !checking
                    contentDescription = "Cek IP dan negara koneksi akun aktif"
                    setOnClickListener { onCheck() }
                }, LayoutParams(-1, -2))
            } else {
                card.isFocusable = true
                card.contentDescription = "Buka ${slot.alias}"
                card.setOnClickListener { onSwitch(slot.uuid) }
            }
            rows.addView(card, LayoutParams(-1, -2).apply { bottomMargin = dp(8) })
            if (active && !checking) {
                scroll.post {
                    scroll.scrollTo(0, scrollY)
                    if (card.top < scroll.scrollY || card.bottom > scroll.scrollY + scroll.height) {
                        scroll.scrollTo(0, card.top)
                    }
                }
            }
        }
    }

    private fun label(value: String, color: Int, size: Float) = TextView(context).apply {
        text = value
        setTextColor(color)
        textSize = size
        setPadding(0, dp(2), 0, dp(2))
    }

    private fun dp(value: Int) = (value * resources.displayMetrics.density).roundToInt()
    private fun rounded(color: Int) = GradientDrawable().apply {
        setColor(color)
        cornerRadius = dp(12).toFloat()
    }

    companion object {
        private val recentIps = LruCache<String, WorkspaceIpResult>(32)
        fun remember(uuid: String, result: WorkspaceIpResult) { recentIps.put(uuid, result) }
        fun forget(uuid: String) { recentIps.remove(uuid) }
    }
}
