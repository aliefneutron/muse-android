// Copyright 2026 Alief Neutron. Apache-2.0.
package com.ldjx.accountmanager

import org.junit.Assert.*
import org.junit.Test

class WorkspaceProtonPolicyTest {
    @Test fun acceptsOfficialAccountNavigationOnly() {
        assertTrue(WorkspaceProtonPolicy.isAccountPage(WorkspaceProtonPolicy.DOWNLOADS))
        assertTrue(WorkspaceProtonPolicy.isAccountPage(WorkspaceProtonPolicy.SIGNUP))
        assertTrue(WorkspaceProtonPolicy.isAccountPage("https://account.proton.me/login"))
        listOf("http://account.protonvpn.com", "https://account.protonvpn.com.evil.test", "https://account.protonvpn.com@evil.test", "https://evil.test@account.protonvpn.com", "https://account.protonvpn.com:444", "file:///account.protonvpn.com").forEach {
            assertFalse(WorkspaceProtonPolicy.isAccountPage(it))
        }
    }
    @Test fun configMessagesRequireExactVpnOrigin() {
        assertTrue(WorkspaceProtonPolicy.isCaptureOrigin("https://account.protonvpn.com"))
        assertTrue(WorkspaceProtonPolicy.isCaptureOrigin("https://account.protonvpn.com:443/"))
        listOf("https://account.proton.me", "https://account.protonvpn.com/downloads", "https://account.protonvpn.com?x=1", "null", "content://account.protonvpn.com").forEach {
            assertFalse(WorkspaceProtonPolicy.isCaptureOrigin(it))
        }
    }
    @Test fun handlesMissingAndroidBlobFilenameWithoutTrustingOtherOrigins() {
        assertEquals("muse.conf", WorkspaceProtonPolicy.downloadName("blob:https://account.protonvpn.com/123", "muse.conf"))
        assertEquals("Proton.conf", WorkspaceProtonPolicy.downloadName("blob:https://account.protonvpn.com/123", "download.bin"))
        assertEquals("Proton.conf", WorkspaceProtonPolicy.downloadName("data:text/plain;base64,AA==", "download.bin"))
        assertNull(WorkspaceProtonPolicy.downloadName("blob:https://evil.test/123", "download.bin"))
        assertNull(WorkspaceProtonPolicy.downloadName("https://account.protonvpn.com/app.apk", "app.apk"))
    }
}
