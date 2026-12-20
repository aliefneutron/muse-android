// Copyright 2026 Alief Neutron. Apache-2.0.
package com.ldjx.accountmanager

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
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
    init {
        orientation = VERTICAL
        setPadding(dp(8), dp(8), dp(8), dp(8))
        addView(scroll, LayoutParams(-1, -1))
    }

    fun render(
        spec: AndroidAccountSessionSpec,
        vpnActive: Boolean,
        pendingUuid: String?,
        onSwitch: (String) -> Unit,
    ) {
        val dark = spec.workspaceDark
        val background = if (dark) 0xFF171A29.toInt() else 0xFFF4F1FF.toInt()
        val primaryText = if (dark) 0xFFF7F4FF.toInt() else 0xFF211536.toInt()
        val muted = if (dark) 0xFFC3BBD5.toInt() else 0xFF564866.toInt()
        val scrollY = scroll.scrollY
        setBackgroundColor(background)
        rows.removeAllViews()
        for (slot in spec.workspaceSlots) {
            val active = slot.uuid == (pendingUuid ?: spec.uuid)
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
            val select = label(slot.alias.ifBlank { "Muse" }, primaryText, 15f).apply {
                setTypeface(typeface, Typeface.BOLD)
                maxLines = 2
                ellipsize = TextUtils.TruncateAt.END
            }
            card.addView(select)
            val route = connectionLabel(slot, vpnActive)
            card.addView(label(route, muted, 12f))
            if (!active && pendingUuid == null) {
                card.isFocusable = true
                card.contentDescription = "Buka ${slot.alias}, $route"
                card.setOnClickListener { onSwitch(slot.uuid) }
            }
            rows.addView(card, LayoutParams(-1, -2).apply { bottomMargin = dp(8) })
            if (active) {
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
        fun connectionLabel(slot: WorkspaceSlot, vpnActive: Boolean): String = when {
            slot.proxyConfigured && slot.proxyEnabled -> "Proxy"
            vpnActive -> "VPN"
            else -> "Langsung"
        }
    }
}
