// Copyright 2026 Alief Neutron. Apache-2.0.
package com.ldjx.accountmanager

/** Main-thread coordinator for the process-wide WebView proxy. No account credentials here. */
internal class SessionProxyRouter(
    private val apply: (String?, (String?) -> Unit) -> Unit,
) {
    private data class Request(val generation: Long, val rule: String?, val complete: (String?) -> Unit)
    private var owner: Any? = null
    private var generation = 0L
    private var pending: Request? = null
    private var busy = false
    private var known = true
    private var appliedRule: String? = null

    fun acquire(owner: Any, rule: String?, complete: (String?) -> Unit) {
        this.owner = owner
        pending = Request(++generation, rule, complete)
        drain()
    }

    fun release(owner: Any) {
        // An Activity finishing late must never clear the next Activity's route.
        if (this.owner !== owner) return
        this.owner = null
        pending = Request(++generation, null) {}
        drain()
    }

    private fun drain() {
        if (busy) return
        val request = pending ?: return
        pending = null
        if (known && appliedRule == request.rule) {
            if (request.generation == generation) request.complete(null)
            drain()
            return
        }
        busy = true
        var completed = false
        val finish: (String?) -> Unit = { error ->
            if (!completed) {
                completed = true
                known = error == null
                if (known) appliedRule = request.rule
                busy = false
                if (request.generation == generation) request.complete(error)
                drain()
            }
        }
        try { apply(request.rule, finish) }
        catch (_: Throwable) { finish("Proxy gagal diterapkan. Periksa pengaturan proxy akun.") }
    }
}
