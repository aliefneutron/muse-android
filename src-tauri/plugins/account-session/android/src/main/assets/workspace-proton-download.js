// Copyright 2026 Alief Neutron. Apache-2.0.
// Runs only in the main frame of account.protonvpn.com. Does not inspect forms.
(() => {
  'use strict';
  if (window.top !== window || location.origin !== 'https://account.protonvpn.com' ||
      window.__workspaceDownloadInstalled || !window.workspaceConfigBridge) return;
  window.__workspaceDownloadInstalled = true;
  const MAX = 65536;
  const blobs = new Map();
  const pending = new Set();
  const create = URL.createObjectURL.bind(URL);
  const originalClick = HTMLAnchorElement.prototype.click;
  const isConfig = name => typeof name === 'string' && /\.conf$/i.test(name.trim());
  const reportError = () => window.workspaceConfigBridge.postMessage(JSON.stringify({ kind: 'error' }));

  URL.createObjectURL = function(blob) {
    const url = create(blob);
    if (blob instanceof Blob && blob.size > 0 && blob.size <= MAX) {
      blobs.set(url, blob);
      if (blobs.size > 16) blobs.delete(blobs.keys().next().value);
    }
    return url;
  };

  async function readDownload(url) {
    const stored = blobs.get(url);
    if (stored) return new Uint8Array(await stored.arrayBuffer());
    const parsed = new URL(url, location.href);
    const localBlob = parsed.protocol === 'blob:' && parsed.origin === location.origin;
    const sameHttps = parsed.protocol === 'https:' && parsed.origin === location.origin;
    const data = parsed.protocol === 'data:' && url.length <= 90000 &&
      /^data:(?:text\/plain|application\/(?:octet-stream|x-wireguard-profile))[,;]/i.test(url);
    if (!localBlob && !sameHttps && !data) throw Error('Unsupported source');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(url, { credentials: 'include', redirect: 'error', signal: controller.signal });
      if (!response.ok || Number(response.headers.get('content-length') || 0) > MAX || !response.body)
        throw Error('Download failed');
      const reader = response.body.getReader();
      const chunks = [];
      let size = 0;
      try {
        while (true) {
          const next = await reader.read();
          if (next.done) break;
          size += next.value.length;
          if (size > MAX) throw Error('Too large');
          chunks.push(next.value);
        }
      } finally { await reader.cancel().catch(() => {}); }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      return bytes;
    } finally { clearTimeout(timer); }
  }

  async function capture(url, name) {
    if (!isConfig(name)) return false;
    if (pending.has(url)) return true;
    pending.add(url);
    try {
      const bytes = await readDownload(url);
      if (!bytes.length || bytes.length > MAX) throw Error('Invalid size');
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      if (!/^\s*\[Interface\]\s*$/mi.test(text) || !/^\s*\[Peer\]\s*$/mi.test(text))
        throw Error('Not WireGuard');
      let binary = '';
      for (let i = 0; i < bytes.length; i += 8192)
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      window.workspaceConfigBridge.postMessage(JSON.stringify({
        kind: 'wireguard', name: name.slice(0, 120), base64: btoa(binary),
      }));
      return true;
    } catch (_) { pending.delete(url); reportError(); return false; }
  }

  window.__workspaceCaptureDownload = (url, name) => capture(String(url), String(name));
  HTMLAnchorElement.prototype.click = function() {
    if (isConfig(this.download)) { void capture(this.href, this.download); return; }
    return originalClick.apply(this, arguments);
  };
  document.addEventListener('click', event => {
    const anchor = event.target && event.target.closest && event.target.closest('a[download]');
    if (anchor && isConfig(anchor.download)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      void capture(anchor.href, anchor.download);
    }
  }, true);
})();
