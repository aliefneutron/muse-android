// Copyright 2026 Alief Neutron. Apache-2.0.
package com.ldjx.accountmanager

import org.junit.Assert.*
import org.junit.Test

class WorkspaceWebshareTest {
    @Test fun identifiesGoogleOAuthWithoutTrustingLookalikeDomains() {
        assertTrue(WorkspaceWebsharePolicy.isGoogleAuthPage("https://accounts.google.com/o/oauth2/v2/auth?client_id=test-only"))
        listOf("http://accounts.google.com", "https://accounts.google.com.evil.test", "https://evil.test@accounts.google.com", "https://accounts.google.com:444", "https://dashboard.webshare.io").forEach {
            assertFalse(WorkspaceWebsharePolicy.isGoogleAuthPage(it))
        }
    }
    @Test fun automaticClipboardImportRequiresANewCopyAfterBrowserLaunch() {
        assertFalse(WorkspaceWebsharePolicy.copiedAfterBrowserLaunch(0, 2000))
        assertFalse(WorkspaceWebsharePolicy.copiedAfterBrowserLaunch(2000, 1000))
        assertFalse(WorkspaceWebsharePolicy.copiedAfterBrowserLaunch(2000, 2000))
        assertTrue(WorkspaceWebsharePolicy.copiedAfterBrowserLaunch(2000, 2001))
    }
    @Test fun requiresExactDashboardOrigin() {
        assertTrue(WorkspaceWebsharePolicy.isOrigin("https://dashboard.webshare.io"))
        assertTrue(WorkspaceWebsharePolicy.isPage("https://dashboard.webshare.io/proxy/list"))
        listOf("http://dashboard.webshare.io", "https://dashboard.webshare.io.evil.test", "https://user@dashboard.webshare.io", "https://dashboard.webshare.io:444").forEach {
            assertFalse(WorkspaceWebsharePolicy.isPage(it))
        }
    }
    @Test fun importsCommonProxyListCopyFormats() {
        assertEquals(listOf("http://test-user:test-only@203.0.113.10:8080"), WorkspaceWebsharePolicy.proxies("http://test-user:test-only@203.0.113.10:8080"))
        assertEquals(listOf("http://test-user:test-only@203.0.113.10:8080"), WorkspaceWebsharePolicy.proxies("203.0.113.10:8080:test-user:test-only"))
        assertEquals(listOf("http://203.0.113.10:8080", "socks5://203.0.113.11:1080"), WorkspaceWebsharePolicy.proxies("203.0.113.10:8080\nsocks5://203.0.113.11:1080"))
    }
    @Test fun rejectsNonProxyClipboardContentsAndOversizedLists() {
        listOf("just-a-password", "https://dashboard.webshare.io/proxy/list", "http://203.0.113.10:0", "file:///etc/passwd", "http://203.0.113.10:80/path", "x".repeat(8193), (1..21).joinToString("\n") { "203.0.113.10:8080" }).forEach {
            assertThrows(Exception::class.java) { WorkspaceWebsharePolicy.proxies(it) }
        }
    }
}
