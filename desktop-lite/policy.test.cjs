// Copyright 2026 Alief Neutron. Apache-2.0.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { navigationKind, parseProxy, matchesProxyAuth, publicSlot, siteFor } = require('./policy.cjs');

test('official sites are allowed; lookalikes and unsafe schemes are blocked', () => {
  assert.equal(navigationKind('muse', 'https://auth.muse.ai/'), 'allowed');
  assert.equal(navigationKind('dola', 'https://www.dola.com/chat/'), 'allowed');
  assert.equal(navigationKind('flow', 'https://flow.google.com/'), 'allowed');
  assert.equal(navigationKind('chatgpt', 'https://auth.openai.com/'), 'allowed');
  assert.equal(navigationKind('flow', 'https://accounts.google.com/signin'), 'google');
  for (const url of ['https://muse.ai.example.test/', 'https://muse.ai@example.test/', 'http://muse.ai', 'https://muse.ai:444/', 'file:///c:/data', 'javascript:void(0)']) {
    assert.equal(navigationKind('muse', url), 'blocked');
  }
  assert.equal(siteFor('__proto__'), null);
});

test('Webshare export and URL credentials are decoded without entering the routing rule', () => {
  const proxy = parseProxy('proxy.example:8080:sample:pass:word@');
  assert.equal(proxy.user, 'sample');
  assert.equal(proxy.password, 'pass:word@');
  assert.equal(proxy.rule, 'http://proxy.example:8080');
  assert.deepEqual(parseProxy('https://name:p%40ss@proxy.example:443'), {
    scheme: 'https', host: 'proxy.example', port: 443, user: 'name', password: 'p@ss', rule: 'https://proxy.example:443',
  });
});

test('unsupported or ambiguous proxy inputs cannot silently become a direct route', () => {
  for (const proxy of ['ftp://proxy.example', 'http://proxy.example/?foo=1', 'http://proxy.example:99999', 'http://p%0a:a@proxy.example', 'http://proxy.example\nhttp://other.example']) {
    assert.throws(() => parseProxy(proxy));
  }
  assert.equal(parseProxy('socks5://sample:pass@proxy.example:1080').unsupported, true);
});

test('only the selected proxy endpoint can receive credentials, never an origin login', () => {
  const proxy = parseProxy('http://sample:pass@proxy.example:8080');
  assert.equal(matchesProxyAuth(proxy, { isProxy: true, host: 'PROXY.EXAMPLE', port: 8080 }), true);
  for (const challenge of [{ isProxy: false, host: 'proxy.example', port: 8080 }, { isProxy: true, host: 'other.example', port: 8080 }, { isProxy: true, host: 'proxy.example', port: 8000 }]) {
    assert.equal(matchesProxyAuth(proxy, challenge), false);
  }
});

test('UI account metadata does not include encrypted proxy data or credentials', () => {
  assert.deepEqual(publicSlot({ id: 'example', name: 'Studio', service: 'muse', proxyEnabled: true, encryptedProxy: 'ciphertext', password: 'sample' }), {
    id: 'example', name: 'Studio', service: 'muse', proxyEnabled: true, proxyConfigured: true,
  });
});

test('embedded portals accept their own login hosts and keep other services out', () => {
  assert.equal(navigationKind('webshare', 'https://dashboard.webshare.io/login'), 'allowed');
  assert.equal(navigationKind('proton', 'https://account.proton.me/login'), 'allowed');
  assert.equal(navigationKind('proton', 'https://account.protonvpn.com/downloads'), 'allowed');
  assert.equal(navigationKind('wireguard', 'https://protonvpn.com/support/wireguard-manual-windows'), 'allowed');
  assert.equal(navigationKind('webshare', 'https://accounts.google.com/signin'), 'google');
  assert.equal(navigationKind('webshare', 'https://dashboard.webshare.io.example.test/'), 'blocked');
  assert.equal(navigationKind('webshare', 'https://account.protonvpn.com/'), 'blocked');
  assert.equal(navigationKind('proton', 'https://mail.proton.me/'), 'blocked');
});
