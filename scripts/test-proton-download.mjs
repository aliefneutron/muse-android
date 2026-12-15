// Copyright 2026 Alief Neutron. Apache-2.0. No real Proton accounts or keys.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
const script = readFileSync(new URL('../src-tauri/plugins/account-session/android/src/main/assets/workspace-proton-download.js', import.meta.url), 'utf8');
const wg = `[Interface]\nPrivateKey = ${Buffer.alloc(32).toString('base64')}\nAddress = 10.2.0.2/32\nDNS = 10.2.0.1\n[Peer]\nPublicKey = ${Buffer.alloc(32, 1).toString('base64')}\nEndpoint = 192.0.2.1:51820\nAllowedIPs = 0.0.0.0/0\n`;

function harness({ origin = 'https://account.protonvpn.com', fetchImpl = async () => { throw Error('Unexpected fetch'); } } = {}) {
  const messages = [];
  const events = {};
  let originalClicks = 0;
  let seq = 0;
  class Url extends URL {
    static createObjectURL() { return `blob:${origin}/${++seq}`; }
    static revokeObjectURL() {}
  }
  class Anchor {
    constructor(href, download) { this.href = href; this.download = download; }
    click() { originalClicks++; }
  }
  const sandbox = {
    location: { origin, href: `${origin}/downloads` }, URL: Url, Blob,
    HTMLAnchorElement: Anchor, TextDecoder, Uint8Array, AbortController,
    setTimeout, clearTimeout, fetch: fetchImpl,
    btoa: value => Buffer.from(value, 'binary').toString('base64'),
    document: { addEventListener: (name, callback) => { events[name] = callback; } },
    workspaceConfigBridge: { postMessage: raw => messages.push(JSON.parse(raw)) },
  };
  sandbox.window = sandbox;
  sandbox.top = sandbox;
  vm.runInNewContext(script, sandbox);
  return { sandbox, messages, events, Anchor, Url, clicks: () => originalClicks };
}
async function waitForMessage(h) {
  const deadline = Date.now() + 1000;
  while (!h.messages.length && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 5));
  assert.ok(h.messages.length, 'Expected an import result');
}

test('Proton generated .conf blob is imported without an external download', async () => {
  const h = harness();
  const url = h.Url.createObjectURL(new Blob([wg]));
  new h.Anchor(url, 'muse-US-FREE.conf').click();
  await waitForMessage(h);
  assert.equal(h.clicks(), 0);
  assert.equal(h.messages[0].kind, 'wireguard');
  assert.equal(Buffer.from(h.messages[0].base64, 'base64').toString(), wg);
});
test('revoked blob URL remains available and duplicate notifications are ignored', async () => {
  const h = harness();
  const url = h.Url.createObjectURL(new Blob([wg]));
  h.Url.revokeObjectURL(url);
  await h.sandbox.__workspaceCaptureDownload(url, 'muse.conf');
  await h.sandbox.__workspaceCaptureDownload(url, 'muse.conf');
  assert.equal(h.messages.length, 1);
  assert.equal(h.messages[0].kind, 'wireguard');
});
test('real click on a config anchor is intercepted', async () => {
  const h = harness();
  const anchor = new h.Anchor(h.Url.createObjectURL(new Blob([wg])), 'muse.conf');
  let prevented = false;
  h.events.click({ target: { closest: () => anchor }, preventDefault() { prevented = true; }, stopImmediatePropagation() {} });
  await waitForMessage(h);
  assert.ok(prevented);
  assert.equal(h.messages[0].kind, 'wireguard');
});
test('unrelated files retain ordinary browser behavior', () => {
  const h = harness();
  new h.Anchor('https://account.protonvpn.com/app.apk', 'app.apk').click();
  assert.equal(h.clicks(), 1);
  assert.equal(h.messages.length, 0);
});
test('a page outside the Proton VPN account origin receives no hook', () => {
  const h = harness({ origin: 'https://evil.test' });
  assert.equal(h.sandbox.__workspaceCaptureDownload, undefined);
});
test('cross-origin config download is rejected before any request', async () => {
  let fetched = false;
  const h = harness({ fetchImpl: async () => { fetched = true; return new Response(wg); } });
  await h.sandbox.__workspaceCaptureDownload('https://evil.test/muse.conf', 'muse.conf');
  assert.equal(fetched, false);
  assert.deepEqual(h.messages, [{ kind: 'error' }]);
});
test('same-origin HTTPS config is read from a bounded stream', async () => {
  const h = harness({ fetchImpl: async (_url, opts) => {
    assert.equal(opts.redirect, 'error');
    return new Response(wg);
  } });
  await h.sandbox.__workspaceCaptureDownload('https://account.protonvpn.com/muse.conf', 'muse.conf');
  assert.equal(Buffer.from(h.messages[0].base64, 'base64').toString(), wg);
});
test('oversized stream and invalid document emit only generic errors', async () => {
  for (const body of ['x'.repeat(65537), '<html>Not a config, do not disclose this content</html>']) {
    const h = harness({ fetchImpl: async () => new Response(body) });
    await h.sandbox.__workspaceCaptureDownload('https://account.protonvpn.com/muse.conf', 'muse.conf');
    assert.deepEqual(h.messages, [{ kind: 'error' }]);
  }
});
test('data URL config downloads also import', async () => {
  const h = harness({ fetchImpl: async url => {
    assert.ok(url.startsWith('data:'));
    return fetch(url);
  } });
  await h.sandbox.__workspaceCaptureDownload(`data:text/plain;base64,${Buffer.from(wg).toString('base64')}`, 'muse.conf');
  assert.equal(h.messages[0].kind, 'wireguard');
});

const webshareScript = readFileSync(new URL('../src-tauri/plugins/account-session/android/src/main/assets/workspace-webshare-copy.js', import.meta.url), 'utf8');
function webshareHarness(origin = 'https://dashboard.webshare.io') {
  const messages = [], ordinary = [], events = {};
  let selection = '';
  const sandbox = {
    location: {origin}, navigator: {clipboard: {writeText: async text => { ordinary.push(text); }}},
    workspaceConfigBridge: {postMessage: raw => messages.push(JSON.parse(raw))}, queueMicrotask,
    getSelection: () => ({toString: () => selection}),
    document: {execCommand: () => true, addEventListener: (name, fn) => {events[name] = fn;}},
  };
  sandbox.window = sandbox; sandbox.top = sandbox;
  vm.runInNewContext(webshareScript, sandbox);
  return {sandbox, messages, ordinary, events, select: text => {selection = text;}};
}
test('Webshare Copy URL returns the proxy to the app', async () => {
  const h = webshareHarness(); const proxy = 'http://test-user:test-only@203.0.113.10:8080';
  await h.sandbox.navigator.clipboard.writeText(proxy);
  assert.deepEqual(h.messages, [{kind: 'proxy', text: proxy}]);
  assert.equal(h.ordinary.length, 0);
});
test('Webshare hook leaves ordinary password, email and OTP copying alone', async () => {
  const h = webshareHarness();
  for (const value of ['test-password-only', 'user@example.test', '123456']) await h.sandbox.navigator.clipboard.writeText(value);
  assert.equal(h.messages.length, 0); assert.equal(h.ordinary.length, 3);
});
test('legacy Webshare copy-to-clipboard selection is captured', () => {
  const h = webshareHarness(); h.select('203.0.113.10:8080:test-user:test-only');
  h.sandbox.document.execCommand('copy');
  assert.equal(h.messages[0].kind, 'proxy');
});
test('Webshare copy listener rejects another website origin', async () => {
  const h = webshareHarness('https://evil.test');
  await h.sandbox.navigator.clipboard.writeText('http://203.0.113.10:8080');
  assert.equal(h.messages.length, 0); assert.equal(h.ordinary.length, 1);
});
test('Webshare duplicate copy paths produce one result', async () => {
  const h = webshareHarness(); const value = 'http://203.0.113.10:8080';
  await h.sandbox.navigator.clipboard.writeText(value);
  h.select(value); h.sandbox.document.execCommand('copy');
  assert.equal(h.messages.length, 1);
});
