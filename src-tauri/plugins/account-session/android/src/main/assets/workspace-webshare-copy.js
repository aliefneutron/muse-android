// Copyright 2026 Alief Neutron. Apache-2.0. Capture explicit proxy Copy actions only.
(() => {
  'use strict';
  if (window.top !== window || location.origin !== 'https://dashboard.webshare.io' ||
      !window.workspaceConfigBridge || window.__workspaceWebshareInstalled) return;
  window.__workspaceWebshareInstalled = true;
  const looksLikeProxy = text => typeof text === 'string' && text.length <= 8192 &&
    /^(?:(?:https?|socks5h?):\/\/)?(?:[^\s@]+@)?(?:[\w.-]+|\[[\da-f:]+\]):\d{1,5}(?::[^\s]+)?\/?(?:\r?\n|$)/i.test(text.trim());
  let last = '';
  let lastAt = 0;
  function capture(text) {
    if (!looksLikeProxy(text)) return false;
    const now = Date.now();
    if (text !== last || now - lastAt > 750) {
      last = text;
      lastAt = now;
      window.workspaceConfigBridge.postMessage(JSON.stringify({ kind: 'proxy', text }));
    }
    return true;
  }
  const clipboard = navigator.clipboard;
  if (clipboard && typeof clipboard.writeText === 'function') {
    const original = clipboard.writeText.bind(clipboard);
    try {
      clipboard.writeText = function(text) {
        if (capture(text)) return Promise.resolve();
        return original(text);
      };
    } catch (_) { /* The copy event and legacy selection path remain available. */ }
  }
  if (typeof document.execCommand === 'function') {
    const original = document.execCommand.bind(document);
    document.execCommand = function(command) {
      const result = original.apply(document, arguments);
      if (String(command).toLowerCase() === 'copy') capture(window.getSelection()?.toString() || '');
      return result;
    };
  }
  document.addEventListener('copy', event => {
    const selected = window.getSelection()?.toString() || '';
    queueMicrotask(() => capture(event.clipboardData?.getData('text/plain') || selected));
  }, true);
})();
