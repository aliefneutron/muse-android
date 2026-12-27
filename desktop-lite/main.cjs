// Copyright 2026 Alief Neutron. Apache-2.0.
'use strict';

const { app, BrowserWindow, WebContentsView, clipboard, dialog, ipcMain, net, safeStorage, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { randomUUID } = require('node:crypto');
const { isIP } = require('node:net');
const { spawn } = require('node:child_process');
const { services, siteFor, portalFor, navigationKind, parseProxy, matchesProxyAuth, publicSlot } = require('./policy.cjs');
const { DeviceSync } = require('./device-sync.cjs');

const uiPath = path.join(__dirname, 'ui', 'index.html');
const uiUrl = pathToFileURL(uiPath).href;
const lock = app.requestSingleInstanceLock();
if (!lock) app.quit();

let win;
let storeFile;
let store = { slots: [], selected: null };
let active;
let portal = null;
let bounds;
let covered = false;
let generation = 0;
let phase = 'empty';
let notice = '';
let openQueue = Promise.resolve();
let ipRequest;
let deviceSync;
const slotSessions = new Map();

function readStore() {
  if (!fs.existsSync(storeFile)) return;
  const data = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
  const ids = new Set();
  if (!Array.isArray(data.slots) || data.slots.some(slot => {
    if (!slot || typeof slot.id !== 'string' || !/^[a-f0-9-]{36}$/.test(slot.id) || ids.has(slot.id) ||
        !siteFor(slot.service) || typeof slot.name !== 'string' || !slot.name || slot.name.length > 60 ||
        typeof slot.proxyEnabled !== 'boolean' || (slot.encryptedProxy !== null && typeof slot.encryptedProxy !== 'string')) return true;
    ids.add(slot.id);
    return false;
  })) throw new Error('Data akun lokal tidak valid.');
  store = { slots: data.slots, selected: ids.has(data.selected) ? data.selected : null };
}

function saveStore(next) {
  const temporary = `${storeFile}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(next), { mode: 0o600 });
  fs.renameSync(temporary, storeFile);
  store = next;
}

function slotFor(id) {
  const slot = store.slots.find(item => item.id === id);
  if (!slot) throw new Error('Akun tidak ditemukan.');
  return slot;
}

function cleanName(input) {
  const name = typeof input === 'string' ? input.trim() : '';
  if (!name || name.length > 60) throw new Error('Nama akun harus berisi 1–60 karakter.');
  return name;
}

function state() {
  const currentPortal = portalFor(portal);
  return {
    slots: store.slots.map(publicSlot), selected: store.selected, phase, notice,
    portal: currentPortal ? { id: portal, name: currentPortal.name, host: new URL(currentPortal.url).hostname } : null,
    deviceSync: deviceSync?.state() ?? { enabled: false, message: 'Belum terhubung ke Android.', lastSyncAt: 0 },
    services: Object.fromEntries(Object.entries(services).map(([id, { name, url, mark, color }]) => [id, { name, host: new URL(url).hostname, mark, color }])),
  };
}

function publish() {
  if (win && !win.isDestroyed()) win.webContents.send('workspace:updated', state());
}

function panelBounds() {
  if (!active || !win || win.isDestroyed() || active.view.webContents.isDestroyed()) return;
  const shown = Boolean(bounds && phase === 'ready' && !covered);
  if (bounds) active.view.setBounds(bounds, { animate: false });
  active.view.setVisible(shown);
}

function closeCurrent() {
  if (ipRequest) { ipRequest.abort(); ipRequest = undefined; }
  const previous = active;
  active = undefined;
  if (!previous) return;
  for (const popup of previous.popups) if (!popup.isDestroyed()) popup.destroy();
  if (win && !win.isDestroyed()) win.contentView.removeChildView(previous.view);
  if (!previous.view.webContents.isDestroyed()) previous.view.webContents.close({ waitForBeforeUnload: false });
  previous.session.flushStorageData();
  void previous.session.cookies.flushStore().catch(() => {});
  return previous.session.closeAllConnections().catch(() => {});
}

function getSession(id) {
  if (slotSessions.has(id)) return slotSessions.get(id);
  const ses = session.fromPartition(`persist:muse-pc-${id}`);
  ses.setPermissionCheckHandler((_contents, permission) => ['fullscreen', 'clipboard-sanitized-write'].includes(permission));
  ses.setPermissionRequestHandler((_contents, permission, reply) => reply(['fullscreen', 'clipboard-sanitized-write'].includes(permission)));
  // Stop requests from service workers and other retained Chromium state after a slot closes.
  ses.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (_details, reply) => reply({ cancel: active?.id !== id }));
  slotSessions.set(id, ses);
  return ses;
}

function checkedProxy(input) {
  const proxy = parseProxy(input);
  if (proxy.unsupported) throw new Error('Untuk SOCKS5 dengan username dan password, salin URL HTTP dari Webshare.');
  return proxy;
}

function proxyFor(slot) {
  if (!slot.proxyEnabled) return null;
  if (!slot.encryptedProxy) throw new Error('Simpan URL proxy untuk akun ini terlebih dahulu.');
  let text;
  try { text = safeStorage.decryptString(Buffer.from(slot.encryptedProxy, 'base64')); }
  catch { throw new Error('Proxy tersimpan tidak dapat dibuka. Tempel ulang URL melalui Setting.'); }
  return checkedProxy(text);
}

function allowedCookie(service, cookie) {
  const host = String(cookie.domain ?? '').replace(/^\./, '').toLowerCase();
  return siteFor(service)?.domains.some(domain => host === domain || host.endsWith('.' + domain));
}

async function exportDeviceAccounts() {
  const accounts = [];
  const accountCookies = {};
  for (const slot of [...store.slots]) {
    let proxyUrl = null;
    if (slot.encryptedProxy) proxyUrl = safeStorage.decryptString(Buffer.from(slot.encryptedProxy, 'base64'));
    accounts.push({
      providerId: slot.service, uuid: slot.id, alias: slot.name, createdAtMs: slot.createdAtMs ?? 0,
      autoAlias: false, proxyUrl, proxyDisabled: !slot.proxyEnabled, timezone: slot.timezone ?? null,
      lightweightChat: false, authState: 'unknown',
    });
    const cookies = await getSession(slot.id).cookies.get({});
    accountCookies[slot.service + ':' + slot.id] = cookies.filter(cookie => allowedCookie(slot.service, cookie)).map(cookie => ({
      name: cookie.name, value: cookie.value, domain: cookie.domain, path: cookie.path, secure: cookie.secure,
      httpOnly: cookie.httpOnly, sameSite: cookie.sameSite === 'unspecified' ? null : cookie.sameSite,
      maxAgeSecs: cookie.session ? null : Math.max(0, Math.floor(cookie.expirationDate - Date.now() / 1000)),
    }));
  }
  return { schemaVersion: 1, exportedAtMs: Date.now(), sourcePlatform: 'windows', accounts, accountCookies,
    groupChats: [], externalAgents: [], cueDirectChats: [], customProviders: [], promptTemplates: [] };
}

async function importDeviceAccounts(changes) {
  for (const change of changes) {
    const incoming = change.account;
    const existing = store.slots.find(slot => slot.id === incoming.uuid);
    if (existing && existing.service !== incoming.providerId) throw new Error('UUID akun dimiliki layanan lain.');
    if (change.metadataChanged && (existing || store.slots.length < 100)) {
      const proxy = incoming.proxyUrl?.trim() || '';
      if (proxy) checkedProxy(proxy);
      const slot = {
        ...existing, id: incoming.uuid, service: incoming.providerId, name: cleanName(incoming.alias),
        proxyEnabled: Boolean(proxy && !incoming.proxyDisabled),
        encryptedProxy: proxy ? safeStorage.encryptString(proxy).toString('base64') : null,
        timezone: typeof incoming.timezone === 'string' ? incoming.timezone.slice(0, 64) : null,
        createdAtMs: existing?.createdAtMs ?? incoming.createdAtMs ?? Date.now(),
      };
      saveStore({ ...store, slots: existing ? store.slots.map(item => item.id === slot.id ? slot : item) : [...store.slots, slot] });
    }
    if (!store.slots.some(slot => slot.id === incoming.uuid) || !change.cookiesChanged) continue;
    const ses = getSession(incoming.uuid);
    const incomingCookies = change.cookies.filter(cookie => allowedCookie(incoming.providerId, cookie));
    if (!incomingCookies.length) continue;
    const previous = (await ses.cookies.get({})).filter(cookie => allowedCookie(incoming.providerId, cookie));
    for (const cookie of incomingCookies) {
      const host = cookie.domain.replace(/^\./, '');
      const secure = Boolean(cookie.secure || cookie.name.startsWith('__Host-') || cookie.name.startsWith('__Secure-'));
      const details = { url: `${secure ? 'https' : 'http'}://${host}${cookie.path || '/'}`,
        name: cookie.name, value: cookie.value, path: cookie.name.startsWith('__Host-') ? '/' : cookie.path || '/',
        secure, httpOnly: Boolean(cookie.httpOnly) };
      if (cookie.domain.startsWith('.') && !cookie.name.startsWith('__Host-')) details.domain = cookie.domain;
      if (['lax', 'strict', 'no_restriction'].includes(cookie.sameSite)) details.sameSite = cookie.sameSite;
      if (typeof cookie.maxAgeSecs === 'number') details.expirationDate = Date.now() / 1000 + Math.max(0, Math.min(cookie.maxAgeSecs, 365 * 86400));
      await ses.cookies.set(details);
    }
    for (const cookie of previous) {
      if (!incomingCookies.some(next => next.name === cookie.name && next.domain.replace(/^\./, '') === cookie.domain.replace(/^\./, '') && (next.path || '/') === cookie.path)) {
        await ses.cookies.remove(`${cookie.secure ? 'https' : 'http'}://${cookie.domain.replace(/^\./, '')}${cookie.path}`, cookie.name);
      }
    }
    await ses.cookies.flushStore();
  }
}

function reportNavigation(entry, kind) {
  if (active !== entry) return;
  if (kind === 'google') {
    notice = entry.isPortal
      ? 'Google membatasi login dari panel ini. Gunakan metode masuk lain yang tersedia di portal.'
      : 'Login Google membutuhkan browser. Pilih Buka di browser untuk melanjutkan.';
  } else {
    notice = 'Tautan di luar layanan ini dibatasi.';
  }
  if (phase === 'loading') phase = 'error';
  panelBounds();
  publish();
}

function guardNavigation(contents, entry) {
  const handle = (event, details) => {
    const url = event.url ?? (typeof details === 'string' ? details : details?.url);
    const kind = navigationKind(entry.service, url);
    if (active !== entry || kind !== 'allowed') {
      event.preventDefault();
      if (active === entry) reportNavigation(entry, kind);
    }
  };
  contents.on('will-navigate', handle);
  contents.on('will-redirect', (event, details, _inPlace, isMainFrame) => {
    if ((event.isMainFrame ?? details?.isMainFrame ?? isMainFrame) === false) return;
    handle(event, details);
  });
  contents.setWindowOpenHandler(({ url }) => {
    const kind = navigationKind(entry.service, url);
    if (active !== entry || kind !== 'allowed') {
      reportNavigation(entry, kind);
      return { action: 'deny' };
    }
    return { action: 'allow', overrideBrowserWindowOptions: {
      parent: win, autoHideMenuBar: true,
      webPreferences: { session: entry.session, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true },
    } };
  });
  contents.on('did-create-window', popup => {
    if (active !== entry) { popup.destroy(); return; }
    entry.popups.add(popup);
    popup.on('closed', () => entry.popups.delete(popup));
    guardNavigation(popup.webContents, entry);
  });
}

function openSlot(id) {
  const slot = slotFor(id);
  if (store.selected !== id) saveStore({ ...store, selected: id });
  portal = null;
  return openPanel({ id, service: slot.service, slot, destination: siteFor(slot.service) });
}

function openPortal(id) {
  const destination = portalFor(id);
  if (!destination) throw new Error('Portal tidak tersedia.');
  portal = id;
  return openPanel({ id: `portal-${id}`, service: id, slot: null, destination });
}

async function closePortal() {
  if (!portal) return;
  if (store.selected) return openSlot(store.selected);
  portal = null;
  generation++;
  phase = 'empty';
  notice = '';
  await closeCurrent();
  publish();
}

function openPanel({ id, service, slot, destination }) {
  const operation = ++generation;
  phase = 'loading'; notice = '';
  panelBounds();
  publish();
  const closing = closeCurrent();
  openQueue = openQueue.catch(() => {}).then(async () => {
    await closing;
    if (generation !== operation || !win || win.isDestroyed()) return;
    try {
      const proxy = slot ? proxyFor(slot) : null;
      const ses = getSession(id);
      await ses.closeAllConnections();
      await ses.setProxy(proxy ? { mode: 'fixed_servers', proxyRules: proxy.rule } : { mode: 'system' });
      if (generation !== operation || win.isDestroyed()) return;
      const view = new WebContentsView({ webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true } });
      const entry = { id, service, isPortal: !slot, view, session: ses, proxy, popups: new Set(), authAttempts: new Map() };
      active = entry;
      guardNavigation(view.webContents, entry);
      view.setVisible(false);
      win.contentView.addChildView(view);
      panelBounds();
      view.webContents.on('did-finish-load', () => {
        if (active !== entry || phase === 'error') return;
        if (navigationKind(entry.service, view.webContents.getURL()) !== 'allowed') return;
        phase = 'ready';
        panelBounds();
        publish();
      });
      view.webContents.on('render-process-gone', () => failPage(entry, 'Panel berhenti. Tekan Muat ulang untuk membukanya kembali.'));
      view.webContents.on('did-fail-load', (_event, code, _text, _url, isMainFrame) => {
        if (isMainFrame && code !== -3) failPage(entry, proxy ? 'Halaman gagal terhubung melalui proxy. Periksa URL dan kredensial di Setting.' : 'Halaman gagal dimuat. Periksa koneksi Windows dan coba lagi.');
      });
      void view.webContents.loadURL(destination.url).catch(() => {
        if (phase !== 'error') failPage(entry, slot ? 'Halaman gagal dimuat. Periksa koneksi akun di Setting.' : 'Portal gagal dimuat. Periksa koneksi Windows.');
      });
    } catch (error) {
      if (generation !== operation) return;
      void closeCurrent();
      phase = 'error';
      notice = !slot ? 'Koneksi portal tidak dapat disiapkan.'
        : error.message?.startsWith('Proxy tersimpan') ? error.message : 'Koneksi akun tidak dapat disiapkan. Periksa pengaturan proxy.';
      publish();
    }
  });
  return openQueue;
}

function failPage(entry, message) {
  if (active !== entry) return;
  phase = 'error'; notice = message;
  panelBounds(); publish();
}

function checkIp(id) {
  const entry = active;
  if (portal) throw new Error('Kembali ke akun untuk memeriksa IP slotnya.');
  if (!entry || entry.id !== id || ipRequest) throw new Error('Buka akun dan tunggu koneksinya siap sebelum mengecek IP.');
  return new Promise((resolve, reject) => {
    let completed = false;
    let attempt = 0;
    const request = net.request({ url: 'https://api.country.is/', session: entry.session, useSessionCookies: false, redirect: 'error' });
    ipRequest = request;
    const timeout = setTimeout(() => finish(new Error('Cek IP melewati batas waktu.')), 12_000);
    function finish(error, result) {
      if (completed) return;
      completed = true; clearTimeout(timeout);
      if (ipRequest === request) ipRequest = undefined;
      if (error) { request.abort(); reject(error); } else resolve(result);
    }
    request.on('login', (challenge, reply) => {
      if (active === entry && attempt++ === 0 && matchesProxyAuth(entry.proxy, challenge)) reply(entry.proxy.user, entry.proxy.password);
      else reply();
    });
    request.on('abort', () => finish(new Error('Pemeriksaan IP dibatalkan.')));
    request.on('error', () => finish(new Error('Cek IP gagal pada koneksi akun ini.')));
    request.on('response', response => {
      if (response.statusCode !== 200) { finish(new Error(`Cek IP gagal (HTTP ${response.statusCode}).`)); return; }
      response.on('error', () => finish(new Error('Respons cek IP tidak lengkap.')));
      let size = 0;
      const chunks = [];
      response.on('data', chunk => {
        size += chunk.length;
        if (size > 8192) finish(new Error('Respons cek IP terlalu besar.'));
        else chunks.push(chunk);
      });
      response.on('end', () => {
        try {
          const { ip, country } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (active !== entry || typeof ip !== 'string' || !isIP(ip) || typeof country !== 'string' || !/^[A-Z]{2}$/.test(country)) throw new Error();
          finish(null, { ip, country, route: entry.proxy ? 'Proxy akun' : 'Jaringan Windows' });
        } catch { finish(new Error('Respons cek IP tidak valid atau akun telah berganti.')); }
      });
    });
    request.end();
  });
}

async function openExternal(target) {
  if (target !== 'selected' || portal) throw new Error('Tujuan tidak tersedia.');
  const slot = slotFor(store.selected);
  const roots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean);
  const browser = ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe']
    .flatMap(exe => roots.map(root => path.join(root, exe)))
    .find(exe => fs.existsSync(exe));
  if (!browser) throw new Error('Pasang Chrome atau Edge untuk memakai profil browser terpisah.');
  const folder = path.join(app.getPath('userData'), 'browser-profiles', slot.id);
  const child = spawn(browser, [`--user-data-dir=${folder}`, '--no-first-run', '--new-window', siteFor(slot.service).url], { detached: true, stdio: 'ignore' });
  await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
  child.unref();
}

function trusted(event) {
  return Boolean(win && !win.isDestroyed() && event.sender === win.webContents && event.senderFrame?.parent === null && event.senderFrame.url === uiUrl);
}

function handle(name, action) {
  ipcMain.handle(`workspace:${name}`, async (event, ...args) => {
    if (!trusted(event)) throw new Error('Halaman ini tidak memiliki izin.');
    return action(...args);
  });
}

function addHandlers() {
  handle('state', state);
  handle('sync-start', address => {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Penyimpanan aman Windows belum tersedia.');
    return deviceSync.start({ address });
  });
  handle('sync-stop', () => deviceSync.stop());
  handle('add', async (service, name) => {
    if (!siteFor(service)) throw new Error('Layanan tidak dikenal.');
    if (store.slots.length >= 100) throw new Error('Daftar akun sudah penuh.');
    const slot = { id: randomUUID(), name: cleanName(name), service, proxyEnabled: false, encryptedProxy: null, createdAtMs: Date.now() };
    saveStore({ ...store, slots: [...store.slots, slot] });
    await openSlot(slot.id);
  });
  handle('open', openSlot);
  handle('portal', openPortal);
  handle('close-portal', closePortal);
  handle('refresh', () => portal ? openPortal(portal) : openSlot(store.selected));
  handle('rename', (id, name) => {
    slotFor(id);
    saveStore({ ...store, slots: store.slots.map(slot => slot.id === id ? { ...slot, name: cleanName(name) } : slot) });
    publish();
  });
  handle('remove', async id => {
    slotFor(id);
    const wasSelected = store.selected === id;
    saveStore({ slots: store.slots.filter(item => item.id !== id), selected: wasSelected ? null : store.selected });
    if (wasSelected && !portal) { generation++; phase = 'empty'; notice = ''; await closeCurrent(); }
    publish();
  });
  handle('save-proxy', async (id, enabled, input, clear) => {
    const slot = slotFor(id);
    if (typeof enabled !== 'boolean' || typeof input !== 'string' || typeof clear !== 'boolean') throw new Error('Pengaturan proxy tidak valid.');
    let encrypted = clear ? null : slot.encryptedProxy;
    if (input.trim()) {
      checkedProxy(input);
      if (!safeStorage.isEncryptionAvailable()) throw new Error('Penyimpanan aman Windows tidak tersedia.');
      encrypted = safeStorage.encryptString(input.trim()).toString('base64');
    }
    if (enabled && !encrypted) throw new Error('Isi URL proxy sebelum mengaktifkannya.');
    saveStore({ ...store, slots: store.slots.map(item => item.id === id ? { ...item, proxyEnabled: enabled, encryptedProxy: encrypted } : item) });
    if (store.selected === id) await openSlot(id); else publish();
  });
  handle('paste-proxy', () => {
    const value = clipboard.readText().trim();
    checkedProxy(value);
    return value;
  });
  handle('check-ip', checkIp);
  handle('external', openExternal);
  ipcMain.on('workspace:bounds', (event, rect, hide) => {
    if (!trusted(event) || !rect || typeof hide !== 'boolean') return;
    if (!['x', 'y', 'width', 'height'].every(key => Number.isFinite(rect[key]))) return;
    const [width, height] = win.getContentSize();
    const x = Math.max(0, Math.min(width, Math.floor(rect.x)));
    const y = Math.max(0, Math.min(height, Math.floor(rect.y)));
    bounds = { x, y, width: Math.max(0, Math.min(width - x, Math.floor(rect.width))), height: Math.max(0, Math.min(height - y, Math.floor(rect.height))) };
    covered = hide;
    panelBounds();
  });
}

function createWindow() {
  win = new BrowserWindow({ width: 1220, height: 820, minWidth: 680, minHeight: 500, title: 'Muse Workspace PC', backgroundColor: '#10111a', autoHideMenuBar: true,
    icon: path.join(__dirname, 'ui', 'app.ico'), webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true },
  });
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('close', () => { generation++; void closeCurrent(); });
  win.on('closed', () => { win = undefined; });
  void win.loadFile(uiPath).then(() => { if (store.selected) void openSlot(store.selected); });
}

app.on('login', (event, contents, _details, challenge, reply) => {
  if (!challenge.isProxy) return;
  event.preventDefault();
  const entry = active;
  const ownsContents = entry && contents && (contents === entry.view.webContents || [...entry.popups].some(popup => popup.webContents === contents));
  if (!ownsContents || !matchesProxyAuth(entry.proxy, challenge)) { reply(); return; }
  const key = `${challenge.host}:${challenge.port}`;
  const tries = entry.authAttempts.get(key) ?? 0;
  entry.authAttempts.set(key, tries + 1);
  if (tries < 6) reply(entry.proxy.user, entry.proxy.password); else reply();
});

if (lock) {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    storeFile = path.join(app.getPath('userData'), 'accounts.json');
    try { fs.mkdirSync(path.dirname(storeFile), { recursive: true }); readStore(); }
    catch { dialog.showErrorBox('Muse Workspace PC', 'Data akun lokal tidak bisa dibaca. Profil browser tidak dihapus.'); app.quit(); return; }
    deviceSync = new DeviceSync({
      file: path.join(app.getPath('userData'), 'device-sync.bin'),
      protect: value => safeStorage.encryptString(value),
      unprotect: value => safeStorage.decryptString(value),
      exportAccounts: exportDeviceAccounts, importAccounts: importDeviceAccounts, onState: publish,
    });
    addHandlers();
    createWindow();
    void deviceSync.start({ resume: true }).catch(() => {
      deviceSync.message = 'Sinkronisasi belum tersambung. Buka Setting → Sinkron Android.';
      publish();
    });
  });
}
