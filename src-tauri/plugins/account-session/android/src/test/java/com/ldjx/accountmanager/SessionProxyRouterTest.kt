// Copyright 2026 Alief Neutron. Apache-2.0.
package com.ldjx.accountmanager

import org.junit.Assert.*
import org.junit.Test

class SessionProxyRouterTest {
    private class Backend {
        val calls = mutableListOf<String?>()
        val callbacks = java.util.ArrayDeque<(String?) -> Unit>()
        val router = SessionProxyRouter { rule, done -> calls.add(rule); callbacks.add(done) }
        fun finish(error: String? = null) = callbacks.removeFirst()(error)
    }

    @Test fun lateOldActivityReleaseCannotClearNewProxy() {
        val b = Backend(); val old = Any(); val next = Any()
        b.router.acquire(old, "http://old:80") {}
        b.finish()
        b.router.release(old)
        b.router.acquire(next, "http://next:80") {}
        b.finish() // old clear completes before the new override can start
        b.finish()
        b.router.release(old) // delayed onDestroy
        assertEquals(listOf("http://old:80", null, "http://next:80"), b.calls)
    }

    @Test fun sameProxyWaitsForApplicationAndOnlyNewestSlotLoads() {
        val b = Backend(); var oldLoads = 0; var newLoads = 0
        b.router.acquire(Any(), "http://proxy:80") { oldLoads++ }
        b.router.acquire(Any(), "http://proxy:80") { newLoads++ }
        assertEquals(0, newLoads)
        b.finish()
        assertEquals(0, oldLoads)
        assertEquals(1, newLoads)
        assertEquals(1, b.calls.size)
    }

    @Test fun directSlotWaitsUntilOldProxyIsCleared() {
        val b = Backend(); var loaded = false
        b.router.acquire(Any(), "http://proxy:80") {}
        b.finish()
        b.router.acquire(Any(), null) { loaded = it == null }
        assertFalse(loaded)
        b.finish()
        assertTrue(loaded)
        assertEquals(listOf("http://proxy:80", null), b.calls)
    }

    @Test fun failuresAreReportedAndSameRuleIsRetried() {
        val b = Backend(); var error: String? = null
        val owner = Any()
        b.router.acquire(owner, "http://proxy:80") { error = it }
        b.finish("Failed")
        assertEquals("Failed", error)
        b.router.acquire(owner, "http://proxy:80") { error = it }
        assertEquals(2, b.calls.size)
        b.finish()
        assertNull(error)
    }

    @Test fun closedSlotNeverReceivesItsLateReadyCallback() {
        val b = Backend(); val owner = Any(); var loaded = false
        b.router.acquire(owner, "http://proxy:80") { loaded = true }
        b.router.release(owner)
        b.finish()
        assertFalse(loaded)
        assertEquals(listOf("http://proxy:80", null), b.calls)
        b.finish()
    }

    @Test fun synchronousBackendExceptionCannotReportSuccess() {
        val router = SessionProxyRouter { _, _ -> throw IllegalStateException("test") }
        var error: String? = null
        router.acquire(Any(), "http://proxy:80") { error = it }
        assertNotNull(error)
    }
}
