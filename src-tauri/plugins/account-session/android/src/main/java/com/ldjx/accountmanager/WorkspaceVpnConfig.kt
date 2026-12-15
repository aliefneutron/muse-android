// Copyright 2026 Alief Neutron. Licensed under Apache-2.0.
package com.ldjx.accountmanager

import com.wireguard.config.Config
import com.wireguard.config.Interface
import java.io.ByteArrayInputStream
import java.net.Inet4Address
import java.net.Inet6Address

/** Only one full-tunnel peer; imported application filters cannot bypass this app. */
internal object WorkspaceVpnConfig {
    const val MAX_BYTES = 65536

    fun parse(bytes: ByteArray, packageName: String): Config {
        require(bytes.isNotEmpty() && bytes.size <= MAX_BYTES) { "Ukuran konfigurasi tidak valid." }
        val parsed = try { Config.parse(ByteArrayInputStream(bytes)) }
        catch (_: Exception) { throw IllegalArgumentException("File bukan konfigurasi WireGuard yang valid. Unduh file .conf dari Proton.") }
        require(parsed.peers.size == 1) { "Gunakan konfigurasi dengan satu server WireGuard." }
        require(parsed.peers[0].endpoint.isPresent) { "Konfigurasi tidak memiliki endpoint server." }
        require(parsed.`interface`.addresses.isNotEmpty()) { "Alamat tunnel tidak tersedia." }
        require(parsed.`interface`.dnsServers.isNotEmpty()) { "Konfigurasi harus memiliki DNS VPN." }
        require(parsed.peers[0].allowedIps.any { it.address is Inet4Address && it.mask == 0 }) {
            "Gunakan konfigurasi full tunnel dengan AllowedIPs = 0.0.0.0/0."
        }
        val enablesV6 = parsed.`interface`.addresses.any { it.address is Inet6Address } ||
            parsed.`interface`.dnsServers.any { it is Inet6Address }
        require(!enablesV6 || parsed.peers[0].allowedIps.any { it.address is Inet6Address && it.mask == 0 }) {
            "Konfigurasi IPv6 harus memiliki rute ::/0. Unduh konfigurasi full tunnel yang lengkap."
        }
        // GoBackend blocks the unconfigured address family when a single peer has a default route.
        // Keep DNS and peer routes intact. Scope the VPN to the host APK, including native traffic.
        val lines = parsed.`interface`.toWgQuickString().lineSequence().filter {
            val key = it.substringBefore('=').trim()
            !key.equals("IncludedApplications", true) && !key.equals("ExcludedApplications", true) && it.isNotBlank()
        }.toList()
        val scoped = Interface.parse(lines + "IncludedApplications = $packageName")
        return Config.Builder().setInterface(scoped).addPeers(parsed.peers).build()
    }
}
