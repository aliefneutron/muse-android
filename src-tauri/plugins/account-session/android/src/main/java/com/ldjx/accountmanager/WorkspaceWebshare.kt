// Copyright 2026 Alief Neutron. Apache-2.0.
package com.ldjx.accountmanager

import java.net.URI

internal object WorkspaceWebsharePolicy {
    const val ORIGIN = "https://dashboard.webshare.io"
    fun isPage(raw: String): Boolean = try {
        val uri = URI(raw)
        uri.scheme == "https" && uri.host == "dashboard.webshare.io" && uri.userInfo == null && (uri.port == -1 || uri.port == 443)
    } catch (_: Exception) { false }
    fun isOrigin(raw: String): Boolean = try {
        val uri = URI(raw)
        isPage(raw) && uri.rawQuery == null && uri.rawFragment == null && (uri.path.isNullOrEmpty() || uri.path == "/")
    } catch (_: Exception) { false }

    fun isGoogleAuthPage(raw: String): Boolean = try {
        val uri = URI(raw)
        uri.scheme == "https" && uri.host == "accounts.google.com" && uri.userInfo == null && (uri.port == -1 || uri.port == 443)
    } catch (_: Exception) { false }

    fun copiedAfterBrowserLaunch(launchedAt: Long, copiedAt: Long) = launchedAt > 0 && copiedAt > launchedAt

    /** One copied URL or a small proxy list. Never returns a password in errors. */
    fun proxies(text: String): List<String> {
        require(text.length <= 8192)
        val lines = text.lineSequence().map { it.trim() }.filter { it.isNotEmpty() }.toList()
        require(lines.isNotEmpty() && lines.size <= 20)
        return lines.map { raw ->
            require(raw.length <= 512 && raw.none { it.isWhitespace() })
            val value = when {
                raw.contains("://") -> raw
                raw.contains('@') -> "http://$raw"
                raw.count { it == ':' } == 3 -> {
                    val parts = raw.split(':', limit = 4)
                    URI("http", "${parts[2]}:${parts[3]}", parts[0], parts[1].toInt(), null, null, null).toASCIIString()
                }
                else -> "http://$raw"
            }
            val uri = URI(value)
            require(uri.scheme.lowercase() in setOf("http", "https", "socks5", "socks5h"))
            require(uri.scheme.lowercase() != "https" || uri.rawUserInfo == null)
            require(!uri.host.isNullOrBlank() && uri.port in 1..65535)
            require((uri.path.isNullOrEmpty() || uri.path == "/") && uri.rawQuery == null && uri.rawFragment == null)
            uri.toASCIIString().trimEnd('/')
        }.distinct()
    }
}

internal object WorkspaceWebshareBridge {
    private var pending: ((String?) -> Unit)? = null
    @Synchronized fun begin(callback: (String?) -> Unit) {
        check(pending == null) { "Webshare sedang dibuka." }
        pending = callback
    }
    fun complete(proxy: String?) {
        val callback = synchronized(this) { pending.also { pending = null } }
        callback?.invoke(proxy)
    }
}

class WorkspaceWebshareActivity : WorkspaceProtonActivity() {
    override val webshare = true
}
