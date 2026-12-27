'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const test = require('node:test');
const { DeviceSync, encryptBundle, decryptBundle, accountFingerprint, cookieFingerprint, privateAddress } = require('./device-sync.cjs');

const id = '11111111-1111-1111-1111-111111111111';
function payload(alias = 'Muse HP') {
  return { schemaVersion: 1, exportedAtMs: Date.now(), sourcePlatform: 'android',
    accounts: [{ providerId: 'muse', uuid: id, alias, autoAlias: false, proxyDisabled: true }],
    accountCookies: { ['muse:' + id]: [{ name: 'test_session', value: 'fake-session', domain: '.muse.ai', path: '/', secure: true }] },
    groupChats: [], externalAgents: [], cueDirectChats: [], customProviders: [], promptTemplates: [] };
}

test('existing Android bundle format preserves accounts and sessions and rejects another pairing key', async () => {
  const data = payload();
  const encrypted = await encryptBundle(data, 'test-passphrase-for-functional-checks');
  assert(!encrypted.includes('fake-session'));
  assert.deepEqual(await decryptBundle(encrypted, 'test-passphrase-for-functional-checks'), data);
  await assert.rejects(decryptBundle(encrypted, 'a-different-test-passphrase'));
});

test('fingerprints ignore cookie expiry countdown and compare host cookie domains consistently', () => {
  const cookie = payload().accountCookies['muse:' + id][0];
  assert.equal(cookieFingerprint([{ ...cookie, maxAgeSecs: 100 }]), cookieFingerprint([{ ...cookie, domain: 'muse.ai', maxAgeSecs: 90 }]));
  assert.equal(accountFingerprint(payload().accounts[0]), accountFingerprint({ ...payload().accounts[0], quotaText: 'unrelated status' }));
  assert(privateAddress('192.168.1.2'));
  assert(!privateAddress('8.8.8.8'));
});

test('LAN exchange imports changes once, returns PC changes and preserves paired state across restart', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'muse-sync-test-'));
  const file = path.join(directory, 'link.bin');
  let imported = 0;
  let stored = payload();
  const options = { file, protect: text => Buffer.from(text), unprotect: bytes => bytes.toString(),
    onState() {}, async importAccounts(changes) { imported += changes.length; if (changes.length) stored = payload(changes[0].account.alias); },
    async exportAccounts() { return structuredClone(stored); } };
  const sync = new DeviceSync(options);
  sync.link = { enabled: true, token: crypto.randomBytes(32).toString('base64url'), passphrase: crypto.randomBytes(32).toString('base64url'),
    port: 0, received: {}, receivedCookies: {} };
  try {
    await sync.start({ resume: true });
    const url = 'http://127.0.0.1:' + sync.link.port + '/workspace-sync';
    const send = async data => {
      const response = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + sync.link.token },
        body: await encryptBundle(data, sync.link.passphrase) });
      assert.equal(response.status, 200);
      return decryptBundle(await response.text(), sync.link.passphrase);
    };
    assert.equal((await send(payload())).accounts[0].alias, 'Muse HP');
    assert.equal(imported, 1);
    stored.accounts[0].alias = 'Diubah di PC';
    assert.equal((await send(payload())).accounts[0].alias, 'Diubah di PC');
    assert.equal(imported, 1, 'Unchanged Android snapshot must not overwrite local PC edits');
    await send(payload('Diubah di HP'));
    assert.equal(imported, 2);
    assert.equal(stored.accounts[0].alias, 'Diubah di HP');
    assert.equal((await fetch(url, { method: 'POST', body: '{}' })).status, 403);
    assert.equal((await fetch(url, { method: 'POST', headers: { Origin: 'https://muse.ai', Authorization: 'Bearer ' + sync.link.token }, body: '{}' })).status, 403);
    await sync.close();
    const restarted = new DeviceSync(options);
    try {
      assert.equal(restarted.link.token, sync.link.token);
      assert.deepEqual(restarted.link.received, sync.link.received);
      await restarted.start({ resume: true });
      await restarted.stop();
      assert.equal(new DeviceSync(options).link.enabled, false);
    } finally { await restarted.close(); }
  } finally {
    await sync.close();
    if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(directory);
  }
});
