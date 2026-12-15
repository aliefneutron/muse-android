// Copyright 2026 Alief Neutron. Licensed under Apache-2.0.
package com.ldjx.accountmanager

import org.junit.Assert.*
import org.junit.Test

class WorkspaceVpnConfigTest {
    private val template = """
        [Interface]
        PrivateKey = AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=
        Address = 10.2.0.2/32
        DNS = 10.2.0.1
        ExcludedApplications = com.example.somewhere
        [Peer]
        PublicKey = AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=
        Endpoint = 192.0.2.1:51820
        AllowedIPs = 0.0.0.0/0
    """.trimIndent()
    private fun parse(text: String) = WorkspaceVpnConfig.parse(text.toByteArray(), "com.example.workspace")
    @Test fun scopesEverySlotToHostApplication() {
        val config = parse(template)
        assertEquals(setOf("com.example.workspace"), config.`interface`.includedApplications)
        assertTrue(config.`interface`.excludedApplications.isEmpty())
        assertEquals(1, config.peers.size)
        assertEquals("192.0.2.1", config.peers[0].endpoint.get().host)
    }
    @Test fun rejectsSplitRoutes() {
        assertThrows(IllegalArgumentException::class.java) { parse(template.replace("0.0.0.0/0", "10.0.0.0/8")) }
    }
    @Test fun rejectsMissingDnsAndEndpoint() {
        assertThrows(IllegalArgumentException::class.java) { parse(template.replace("DNS = 10.2.0.1", "")) }
        assertThrows(IllegalArgumentException::class.java) { parse(template.replace("Endpoint = 192.0.2.1:51820", "")) }
    }
    @Test fun rejectsOversizedInput() {
        assertThrows(IllegalArgumentException::class.java) { parse("x".repeat(WorkspaceVpnConfig.MAX_BYTES + 1)) }
    }
    @Test fun invalidPrivateKeyIsNeverRepeatedInError() {
        val secret = "do-not-display-my-private-key"
        val error = assertThrows(IllegalArgumentException::class.java) {
            parse(template.replace("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=", secret))
        }
        assertFalse(error.message!!.contains(secret))
    }
    @Test fun rejectsUnroutedIpv6() {
        assertThrows(IllegalArgumentException::class.java) { parse(template.replace("10.2.0.2/32", "10.2.0.2/32, fd00::2/128")) }
    }
}
