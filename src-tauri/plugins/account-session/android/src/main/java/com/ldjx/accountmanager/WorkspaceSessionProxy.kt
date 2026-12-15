// Copyright 2026 Alief Neutron. Apache-2.0.
package com.ldjx.accountmanager

import android.os.Handler
import android.os.Looper
import androidx.webkit.ProxyConfig
import androidx.webkit.ProxyController
import androidx.webkit.WebViewFeature
import java.net.URI
import java.util.concurrent.Executor

internal object WorkspaceSessionProxy {
    private val handler = Handler(Looper.getMainLooper())
    private val executor = Executor { handler.post(it) }
    private var unusable = false
    private val router = SessionProxyRouter { rule, complete ->
        if (unusable) {
            complete("Status proxy belum pasti. Tutup lalu buka ulang aplikasi sebelum melanjutkan.")
        } else if (!WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE)) {
            complete("WebView ini tidak mendukung proxy akun. Perbarui Android System WebView.")
        } else {
            // A missing callback must not leave the slot waiting indefinitely.
            val timeout = Runnable {
                // A late WebView callback may still change the route. Block all new loads
                // until process restart, rather than overlapping it with a second override.
                unusable = true
                complete("Penerapan proxy tidak selesai. Tutup lalu buka ulang aplikasi.")
            }
            handler.postDelayed(timeout, 15_000)
            val ready = Runnable { handler.removeCallbacks(timeout); complete(null) }
            try {
                if (rule == null) {
                    ProxyController.getInstance().clearProxyOverride(executor, ready)
                } else {
                    val config = ProxyConfig.Builder().addProxyRule(rule)
                        .addBypassRule("localhost").addBypassRule("127.0.0.1")
                        .addBypassRule("[::1]").addBypassRule("tauri.localhost")
                        .addBypassRule("*.localhost").build()
                    ProxyController.getInstance().setProxyOverride(config, executor, ready)
                }
            } catch (_: Throwable) {
                handler.removeCallbacks(timeout)
                complete("Proxy gagal diterapkan. Periksa pengaturan proxy akun.")
            }
        }
    }

    fun acquire(owner: Any, proxyUrl: String?, complete: (String?) -> Unit) {
        val rule = proxyUrl?.trim()?.trimEnd('/')?.takeIf { it.isNotEmpty() }
        if (rule != null && !validRule(rule)) {
            complete("Alamat proxy tidak didukung. Simpan ulang proxy melalui pengaturan akun.")
            return
        }
        router.acquire(owner, rule, complete)
    }

    fun release(owner: Any) = router.release(owner)

    private fun validRule(rule: String): Boolean = runCatching {
        val uri = URI(rule)
        !rule.any { it.isWhitespace() } && uri.rawUserInfo == null &&
            uri.scheme in setOf("http", "https", "socks", "socks4", "socks5") &&
            !uri.host.isNullOrEmpty() && uri.port in 1..65535 &&
            uri.rawQuery == null && uri.rawFragment == null && uri.rawPath.isNullOrEmpty()
    }.getOrDefault(false)
}
