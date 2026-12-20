// Copyright 2026 Alief Neutron. Apache-2.0.
package com.ldjx.accountmanager

import org.json.JSONObject
import java.net.Proxy
import java.net.URL
import javax.net.ssl.HttpsURLConnection

internal data class WorkspaceIpResult(val ip: String, val country: String)

internal object WorkspaceIpCheck {
    fun read(proxy: Proxy? = null): WorkspaceIpResult {
        val endpoint = URL("https://api.country.is/")
        val connection = (if (proxy == null) endpoint.openConnection() else endpoint.openConnection(proxy)) as HttpsURLConnection
        try {
            connection.apply {
                connectTimeout = 12_000
                readTimeout = 12_000
                useCaches = false
                instanceFollowRedirects = false
                setRequestProperty("Accept", "application/json")
            }
            val status = connection.responseCode
            check(status == 200) { "HTTP $status" }
            val raw = connection.inputStream.use { stream ->
                val buffer = ByteArray(8193)
                var used = 0
                while (used < buffer.size) {
                    val count = stream.read(buffer, used, buffer.size - used)
                    if (count < 0) break
                    used += count
                }
                check(used <= 8192)
                buffer.copyOf(used).toString(Charsets.UTF_8)
            }
            val data = JSONObject(raw)
            val ip = data.getString("ip")
            val country = data.getString("country")
            check(ip.length in 3..64 && ip.matches(Regex("[0-9a-fA-F:.]+")))
            check(country.matches(Regex("[A-Z]{2}")))
            return WorkspaceIpResult(ip, country)
        } finally {
            connection.disconnect()
        }
    }
}
