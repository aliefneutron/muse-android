// Copyright 2026 Alief Neutron. Apache-2.0.
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const { promisify } = require('node:util');
const QRCode = require('qrcode');
const { siteFor } = require('./policy.cjs');

const deriveKey = promisify(crypto.pbkdf2);
const MAX_BYTES = 16 * 1024 * 1024;

function privateAddress(address) {
  const ip = String(address).replace(/^::ffff:/, '');
  const parts = ip.split('.').map(Number);
  return parts.length === 4 && parts.every(n => Number.isInteger(n) && n >= 0 && n <= 255) &&
    (parts[0] === 10 || parts[0] === 127 || (parts[0] === 192 && parts[1] === 168) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31));
}

function cookieFingerprint(cookies) {
  const normalized = cookies.map(c => [c.name, c.value, c.domain.replace(/^\./, '').toLowerCase(), c.path || '/']);
  const rows = normalized.map(row => JSON.stringify(row)).sort();
  return crypto.createHash('sha256').update('[' + rows.join(',') + ']').digest('hex');
}

function accountFingerprint(account) {
  return crypto.createHash('sha256').update(JSON.stringify([
    account.alias, Boolean(account.autoAlias), account.timezone || '',
    account.proxyUrl || '', Boolean(account.proxyDisabled),
  ])).digest('hex');
}

async function encryptBundle(payload, passphrase) {
  const salt = crypto.randomBytes(16);
  const nonce = crypto.randomBytes(12);
  const key = await deriveKey(passphrase, salt, 120000, 32, 'sha256');
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload)), cipher.final(), cipher.getAuthTag()]);
  return JSON.stringify({
    magic: 'MAAM_SYNC', version: 1, kdf: 'pbkdf2-sha256', iterations: 120000, cipher: 'aes-256-gcm',
    saltB64: salt.toString('base64'), nonceB64: nonce.toString('base64'), ciphertextB64: ciphertext.toString('base64'),
    createdAtMs: payload.exportedAtMs, sourcePlatform: 'windows', accountCount: payload.accounts.length,
  });
}

async function decryptBundle(input, passphrase) {
  if (Buffer.byteLength(input) > MAX_BYTES) throw new Error('Paket sinkronisasi terlalu besar.');
  const envelope = JSON.parse(input);
  if (envelope.magic !== 'MAAM_SYNC' || envelope.version !== 1 || envelope.kdf !== 'pbkdf2-sha256' ||
      envelope.cipher !== 'aes-256-gcm' || envelope.iterations !== 120000) throw new Error('Format sinkronisasi tidak didukung.');
  const salt = Buffer.from(envelope.saltB64, 'base64');
  const nonce = Buffer.from(envelope.nonceB64, 'base64');
  const ciphertext = Buffer.from(envelope.ciphertextB64, 'base64');
  if (salt.length !== 16 || nonce.length !== 12 || ciphertext.length < 16) throw new Error('Paket sinkronisasi tidak valid.');
  const key = await deriveKey(passphrase, salt, 120000, 32, 'sha256');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, nonce);
  decipher.setAuthTag(ciphertext.subarray(-16));
  const payload = JSON.parse(Buffer.concat([decipher.update(ciphertext.subarray(0, -16)), decipher.final()]).toString('utf8'));
  if (payload.schemaVersion !== 1 || !Array.isArray(payload.accounts) || payload.accounts.length > 100 ||
      !payload.accountCookies || typeof payload.accountCookies !== 'object') throw new Error('Data akun tidak valid.');
  const ids = new Set();
  for (const account of payload.accounts) {
    if (!siteFor(account.providerId) || !/^[a-f0-9-]{36}$/.test(account.uuid) || ids.has(account.uuid) ||
        typeof account.alias !== 'string' || !account.alias.trim() || account.alias.length > 60) throw new Error('Data akun tidak valid.');
    ids.add(account.uuid);
    const cookies = payload.accountCookies[account.providerId + ':' + account.uuid] ?? [];
    if (!Array.isArray(cookies) || cookies.length > 2000 || cookies.some(c =>
      typeof c.name !== 'string' || typeof c.value !== 'string' || typeof c.domain !== 'string' ||
      c.name.length > 1024 || c.value.length > 32768)) throw new Error('Sesi akun tidak valid.');
  }
  return payload;
}

class DeviceSync {
  constructor({ file, protect, unprotect, exportAccounts, importAccounts, onState }) {
    Object.assign(this, { file, protect, unprotect, exportAccounts, importAccounts, onState });
    this.link = null;
    this.server = null;
    this.lastSyncAt = 0;
    this.message = 'Belum terhubung ke Android.';
    this.queue = Promise.resolve();
    if (fs.existsSync(file)) {
      try { this.link = JSON.parse(unprotect(fs.readFileSync(file))); }
      catch { this.message = 'Hubungkan ulang Android untuk memulihkan sinkronisasi.'; }
    }
  }

  state() {
    const connected = Boolean(this.server && this.lastSyncAt && Date.now() - this.lastSyncAt < 20000);
    const message = this.server && this.lastSyncAt && !connected ? 'Menunggu Android di Wi-Fi yang sama.' : this.message;
    return { enabled: Boolean(this.server), connected, lastSyncAt: this.lastSyncAt, message };
  }

  persist() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, this.protect(JSON.stringify(this.link)));
    fs.renameSync(tmp, this.file);
  }

  async start({ resume = false, address: requestedAddress } = {}) {
    if (!this.server) {
      if (resume && !this.link?.enabled) return this.state();
      if (!this.link?.enabled) {
        this.link = { enabled: true, token: crypto.randomBytes(32).toString('base64url'),
          passphrase: crypto.randomBytes(32).toString('base64url'), port: 0, received: {}, receivedCookies: {} };
      }
      const server = http.createServer((req, res) => {
        this.receive(req, res).catch(() => {
          if (!res.headersSent) res.writeHead(400, { 'Content-Type': 'text/plain' });
          res.end('Sinkronisasi gagal. Coba hubungkan ulang.');
        });
      });
      server.requestTimeout = 15000;
      server.headersTimeout = 10000;
      server.maxConnections = 8;
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(this.link.port, '0.0.0.0', resolve);
      });
      server.on('error', () => { this.message = 'Koneksi sinkronisasi terputus. Hubungkan ulang Android.'; this.onState(); });
      this.server = server;
      this.link.port = server.address().port;
      try { this.persist(); } catch (error) { await this.close(); throw error; }
      this.message = 'Menunggu Android. Hubungkan kedua perangkat ke Wi-Fi yang sama.';
      this.statusTimer = setInterval(() => {
        const connected = this.state().connected;
        if (connected !== this.reportedConnected) { this.reportedConnected = connected; this.onState(); }
      }, 5000);
      this.statusTimer.unref();
      this.onState();
    }
    if (resume) return this.state();
    const addresses = Object.entries(os.networkInterfaces()).flatMap(([name, entries]) =>
      (entries ?? []).filter(item => item.family === 'IPv4' && !item.internal && privateAddress(item.address))
        .map(item => ({ name, address: item.address })));
    if (!addresses.length) throw new Error('Sambungkan PC ke Wi-Fi atau jaringan lokal terlebih dahulu.');
    // Prefer the regular LAN interface over virtual adapters.
    const selected = addresses.find(item => item.address === requestedAddress)
      ?? addresses.find(item => /wi-?fi|wlan/i.test(item.name))
      ?? addresses.find(item => !/virtual|vmware|vethernet|vpn|tap|tun|bluetooth/i.test(item.name))
      ?? addresses[0];
    const address = selected.address;
    const pairing = { version: 1, name: os.hostname(), url: `http://${address}:${this.link.port}/workspace-sync`,
      token: this.link.token, passphrase: this.link.passphrase };
    const code = 'muse-workspace://pair?data=' + Buffer.from(JSON.stringify(pairing)).toString('base64url');
    return { ...this.state(), addresses, address,
      qrDataUrl: await QRCode.toDataURL(code, { width: 300, margin: 2, errorCorrectionLevel: 'M' }) };
  }

  async close() {
    clearInterval(this.statusTimer);
    const server = this.server;
    this.server = null;
    if (server) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  }

  async stop() {
    await this.close();
    if (this.link) { this.link.enabled = false; this.persist(); }
    this.message = 'Sinkronisasi Android dinonaktifkan.';
    this.onState();
    return this.state();
  }

  async receive(req, res) {
    const link = this.link;
    const server = this.server;
    const expected = Buffer.from('Bearer ' + this.link.token);
    const provided = Buffer.from(req.headers.authorization ?? '');
    if (!privateAddress(req.socket.remoteAddress) || req.headers.origin || req.url !== '/workspace-sync' ||
        req.method !== 'POST' || provided.length !== expected.length || !crypto.timingSafeEqual(expected, provided)) {
      res.writeHead(403); res.end(); return;
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BYTES) { res.writeHead(413); res.end(); return; }
      chunks.push(chunk);
    }
    const incoming = await decryptBundle(Buffer.concat(chunks).toString('utf8'), this.link.passphrase);
    const perform = async () => {
      if (this.link !== link || this.server !== server || !link.enabled) throw new Error('Sinkronisasi dihentikan.');
      const records = {};
      const cookies = {};
      const changes = [];
      for (const account of incoming.accounts) {
        const key = account.providerId + ':' + account.uuid;
        const recordHash = accountFingerprint(account);
        const sessionHash = cookieFingerprint(incoming.accountCookies[key] ?? []);
        records[key] = recordHash;
        cookies[key] = sessionHash;
        const metadataChanged = recordHash !== this.link.received[key];
        const cookiesChanged = sessionHash !== this.link.receivedCookies[key];
        if (metadataChanged || cookiesChanged) changes.push({
          account, metadataChanged, cookiesChanged, cookies: incoming.accountCookies[key] ?? [],
        });
      }
      await this.importAccounts(changes);
      const outgoing = await this.exportAccounts();
      const encrypted = await encryptBundle(outgoing, this.link.passphrase);
      if (this.link !== link || this.server !== server || !link.enabled) throw new Error('Sinkronisasi dihentikan.');
      this.link.received = records;
      this.link.receivedCookies = cookies;
      this.persist();
      this.lastSyncAt = Date.now();
      this.message = 'Terhubung. Akun disinkronkan otomatis.';
      this.onState();
      return encrypted;
    };
    const operation = this.queue.then(perform);
    this.queue = operation.catch(() => {});
    const result = await operation;
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(result);
  }
}

module.exports = { DeviceSync, encryptBundle, decryptBundle, cookieFingerprint, accountFingerprint, privateAddress };
