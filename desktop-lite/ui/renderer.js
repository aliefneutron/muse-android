// Copyright 2026 Alief Neutron. Apache-2.0.
'use strict';
const $ = id => document.getElementById(id);
const api = window.workspace;
let snapshot;
let editingId = null;
let settingsId = null;
let deletingId = null;
let pending = false;

function errorText(error) {
  return String(error?.message ?? 'Operasi gagal.').replace(/^Error invoking remote method '[^']+': Error: /, '').split('\n')[0];
}

function syncBounds() {
  const rect = $('canvas').getBoundingClientRect();
  api.bounds({ x: rect.x, y: rect.y, width: rect.width, height: rect.height }, $('editor').open || $('settings-dialog').open || $('delete-dialog').open);
}

function selectedSlot() {
  return snapshot?.slots.find(slot => slot.id === snapshot.selected);
}

function renderAccounts() {
  if (!snapshot) return;
  const list = $('accounts');
  const filter = $('filter').value;
  const hadFocus = document.activeElement?.dataset.slotId;
  list.replaceChildren();
  const slots = snapshot.slots.filter(slot => filter === 'all' || slot.service === filter);
  if (!slots.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = filter === 'all' ? 'Tambahkan akun untuk memulai.' : 'Belum ada akun untuk layanan ini.';
    list.append(empty);
  }
  for (const slot of slots) {
    const provider = snapshot.services[slot.service];
    const row = document.createElement('div');
    row.className = 'account-row';
    const button = document.createElement('button');
    button.className = 'account';
    button.type = 'button';
    button.dataset.slotId = slot.id;
    button.setAttribute('aria-current', String(slot.id === snapshot.selected));
    button.addEventListener('click', async () => {
      if (slot.id === snapshot.selected && !snapshot.portal) return;
      try { await api.open(slot.id); } catch (error) { showError(error); }
    });
    const avatar = document.createElement('span');
    avatar.className = 'avatar';
    avatar.style.setProperty('--color', provider.color);
    avatar.textContent = provider.mark;
    avatar.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.className = 'account-text';
    const name = document.createElement('span');
    name.className = 'account-name'; name.textContent = slot.name;
    const service = document.createElement('span');
    service.className = 'account-service'; service.textContent = provider.name;
    text.append(name, service);
    button.append(avatar, text);
    const remove = document.createElement('button');
    remove.className = 'account-remove';
    remove.type = 'button';
    remove.dataset.removeSlotId = slot.id;
    remove.title = `Hapus ${slot.name}`;
    remove.setAttribute('aria-label', `Hapus ${slot.name} (${provider.name})`);
    remove.disabled = pending;
    remove.textContent = '×';
    remove.addEventListener('click', () => openDeleteDialog(slot.id));
    row.append(button, remove);
    list.append(row);
    if (hadFocus === slot.id) button.focus({ preventScroll: true });
  }
}

function update(next) {
  if (!snapshot) {
    for (const [id, service] of Object.entries(next.services)) {
      $('filter').add(new Option(service.name, id));
      $('service').add(new Option(service.name, id));
    }
  }
  snapshot = next;
  $('sync-note').textContent = next.deviceSync?.message ?? 'Belum terhubung ke Android.';
  $('sync-stop').hidden = !next.deviceSync?.enabled;
  const slot = selectedSlot();
  $('account-title').textContent = next.portal?.name ?? slot?.name ?? 'Pilih akun';
  $('host').textContent = next.portal?.host ?? (slot ? next.services[slot.service].host : '');
  $('host').hidden = !next.portal && !slot;
  $('route-label').textContent = next.portal ? 'Portal' : slot ? slot.proxyEnabled ? 'Proxy akun' : 'Jaringan Windows' : '';
  $('browser').hidden = Boolean(next.portal);
  $('browser').disabled = !slot;
  $('portal-close').hidden = !next.portal;
  $('portal-paste').hidden = next.portal?.id !== 'webshare' || !slot;
  $('reload').disabled = (!slot && !next.portal) || next.phase === 'loading';
  $('notice').textContent = next.phase === 'error' ? '' : next.notice;
  $('notice').hidden = !$('notice').textContent;
  $('loading').hidden = next.phase !== 'loading';
  $('hero').hidden = next.phase !== 'empty' && next.phase !== 'error';
  $('hero-title').textContent = next.phase === 'error' ? next.portal?.name ?? 'Panel akun' : next.slots.length ? 'Pilih akun' : 'Belum ada akun';
  $('hero-text').textContent = next.phase === 'error' ? next.notice : next.slots.length ? 'Pilih akun di panel samping untuk membukanya.' : 'Tambahkan akun Muse, Dola, Flow, atau ChatGPT.';
  renderAccounts();
  syncBounds();
}

function showError(error) {
  $('notice').textContent = errorText(error);
  $('notice').hidden = false;
  syncBounds();
}

function openEditor(slot) {
  editingId = slot?.id ?? null;
  $('editor-title').textContent = slot ? 'Ubah nama akun' : 'Tambah akun';
  $('service-row').hidden = Boolean(slot);
  $('service').disabled = Boolean(slot);
  if (!slot) {
    const filter = $('filter').value;
    $('service').value = filter === 'all' ? selectedSlot()?.service ?? 'muse' : filter;
  }
  $('alias').value = slot?.name ?? '';
  $('editor-error').textContent = '';
  $('editor').showModal();
  $('alias').focus();
  syncBounds();
}

function settingsTab(tab) {
  for (const button of document.querySelectorAll('[data-setting]')) {
    const active = button.dataset.setting === tab;
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
    $(`panel-${button.dataset.setting}`).hidden = !active;
  }
}

function refreshSettings() {
  const slot = snapshot.slots.find(item => item.id === settingsId);
  $('settings-slot').textContent = slot ? `Akun ${slot.name}` : 'Pilih akun untuk mengatur proxy';
  $('proxy-enabled').checked = Boolean(slot?.proxyEnabled);
  $('proxy-config').value = '';
  $('saved-proxy').textContent = slot?.proxyConfigured ? 'URL tersimpan. Kosongkan kolom untuk memakai URL yang sama.' : 'Belum ada URL proxy tersimpan.';
  $('proxy-clear').disabled = !slot?.proxyConfigured;
  for (const id of ['proxy-enabled', 'proxy-config', 'proxy-save', 'check-ip', 'proton-check', 'paste-proxy']) $(id).disabled = !slot;
  $('account-actions').hidden = !slot;
}

function openSettings(tab = 'proxy') {
  if (!snapshot) return;
  settingsId = snapshot.selected;
  refreshSettings(); settingsTab(tab);
  $('connection-note').textContent = 'Cek IP memakai pengaturan yang sudah disimpan.';
  $('webshare-note').textContent = '';
  $('settings-dialog').showModal(); $(`tab-${tab}`).focus(); syncBounds();
}

async function saveProxy(clear = false) {
  if (!settingsId || pending) return;
  pending = true;
  $('connection-note').textContent = 'Menyimpan…';
  try {
    await api.saveProxy(settingsId, clear ? false : $('proxy-enabled').checked, clear ? '' : $('proxy-config').value, clear);
    refreshSettings();
    $('connection-note').textContent = 'Pengaturan disimpan.';
  } catch (error) { $('connection-note').textContent = errorText(error); }
  finally { pending = false; }
}

async function checkIp() {
  if (!settingsId || pending) return;
  pending = true;
  settingsTab('proxy');
  $('connection-note').textContent = 'Memeriksa IP akun…';
  try {
    const result = await api.checkIp(settingsId);
    $('connection-note').textContent = `IP ${result.ip} · ${result.country} · ${result.route}`;
  } catch (error) { $('connection-note').textContent = errorText(error); }
  finally { pending = false; }
}

$('add').addEventListener('click', () => openEditor());
$('cancel').addEventListener('click', () => $('editor').close());
$('filter').addEventListener('change', renderAccounts);
$('account-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (pending) return;
  pending = true;
  try {
    if (editingId) await api.rename(editingId, $('alias').value);
    else {
      $('filter').value = 'all';
      await api.add($('service').value, $('alias').value);
    }
    $('editor').close();
  } catch (error) { $('editor-error').textContent = errorText(error); }
  finally { pending = false; }
});
$('reload').addEventListener('click', () => api.refresh().catch(showError));
$('browser').addEventListener('click', () => api.external('selected').catch(showError));
$('portal-close').addEventListener('click', () => api.closePortal().catch(showError));
$('focus').addEventListener('click', () => {
  const wide = $('frame').classList.toggle('focus');
  $('focus').setAttribute('aria-pressed', String(wide));
  $('focus').title = wide ? 'Tampilkan sidebar' : 'Perluas panel';
  syncBounds();
});
$('settings-open').addEventListener('click', () => openSettings());
$('settings-close').addEventListener('click', () => $('settings-dialog').close());
$('proxy-save').addEventListener('click', () => saveProxy());
$('proxy-clear').addEventListener('click', () => saveProxy(true));
$('check-ip').addEventListener('click', checkIp);
$('proton-check').addEventListener('click', checkIp);
$('rename').addEventListener('click', () => {
  const slot = selectedSlot(); if (!slot) return;
  $('settings-dialog').close(); openEditor(slot);
});
function openDeleteDialog(id) {
  if (pending || $('delete-dialog').open) return;
  const slot = snapshot?.slots.find(item => item.id === id);
  if (!slot) return;
  deletingId = slot.id;
  $('delete-account-name').textContent = `Hapus “${slot.name}” dari daftar?`;
  $('delete-error').textContent = '';
  $('delete-error').hidden = true;
  $('delete-dialog').showModal();
  $('delete-cancel').focus();
  syncBounds();
}

async function confirmDeleteAccount() {
  const id = deletingId;
  if (!id || pending) return;
  pending = true;
  const controls = () => [$('delete-confirm'), $('delete-cancel'), $('remove'), ...document.querySelectorAll('[data-remove-slot-id]')];
  for (const button of controls()) button.disabled = true;
  $('delete-error').hidden = true;
  try {
    await api.remove(id);
    $('delete-dialog').close();
    if (!selectedSlot() && $('settings-dialog').open) $('settings-dialog').close();
  } catch (error) {
    $('delete-error').textContent = errorText(error);
    $('delete-error').hidden = false;
  } finally {
    pending = false;
    for (const button of controls()) button.disabled = false;
  }
}
$('remove').addEventListener('click', () => openDeleteDialog(settingsId));
$('delete-confirm').addEventListener('click', confirmDeleteAccount);
$('delete-cancel').addEventListener('click', () => $('delete-dialog').close());
$('delete-dialog').addEventListener('cancel', event => {
  if (pending) event.preventDefault();
});
$('delete-dialog').addEventListener('close', () => { deletingId = null; });
async function pasteProxy() {
  try {
    const url = await api.pasteProxy();
    if (!$('settings-dialog').open) openSettings();
    $('proxy-config').value = url;
    $('proxy-enabled').checked = true;
    settingsTab('proxy'); $('proxy-config').focus();
    $('connection-note').textContent = 'URL diperoleh. Tekan Simpan untuk menerapkannya.';
  } catch (error) {
    if ($('settings-dialog').open) $('webshare-note').textContent = errorText(error);
    else showError(error);
  }
}
$('paste-proxy').addEventListener('click', pasteProxy);
$('portal-paste').addEventListener('click', pasteProxy);
async function showSyncQr() {
  if (pending) return;
  pending = true;
  $('sync-start').disabled = true;
  $('sync-note').textContent = 'Menyiapkan QR…';
  try {
    const result = await api.startSync($('sync-address').value || undefined);
    $('sync-qr').src = result.qrDataUrl;
    $('sync-qr').hidden = false;
    $('sync-note').textContent = result.message;
    $('sync-stop').hidden = false;
    $('sync-address').replaceChildren();
    for (const network of result.addresses) $('sync-address').add(new Option(`${network.name} · ${network.address}`, network.address));
    $('sync-address').value = result.address;
    $('sync-address-label').hidden = result.addresses.length < 2;
  } catch (error) { $('sync-note').textContent = errorText(error); }
  finally { pending = false; $('sync-start').disabled = false; }
}
$('sync-start').addEventListener('click', showSyncQr);
$('sync-address').addEventListener('change', showSyncQr);
$('sync-stop').addEventListener('click', async () => {
  if (pending) return;
  pending = true;
  $('sync-stop').disabled = true;
  try {
    await api.stopSync();
    $('sync-qr').hidden = true;
    $('sync-qr').removeAttribute('src');
    $('sync-address-label').hidden = true;
  } catch (error) { $('sync-note').textContent = errorText(error); }
  finally { pending = false; $('sync-stop').disabled = false; }
});
for (const button of document.querySelectorAll('[data-setting]')) {
  button.addEventListener('click', () => settingsTab(button.dataset.setting));
  button.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const tabs = ['proxy', 'webshare', 'proton', 'sync'];
    const index = (tabs.indexOf(button.dataset.setting) + (event.key === 'ArrowLeft' ? tabs.length - 1 : 1)) % tabs.length;
    settingsTab(tabs[index]); $(`tab-${tabs[index]}`).focus();
  });
}
for (const button of document.querySelectorAll('[data-portal]')) {
  button.addEventListener('click', () => {
    const opening = api.portal(button.dataset.portal);
    $('settings-dialog').close();
    opening.catch(showError);
  });
}
for (const id of ['editor', 'settings-dialog', 'delete-dialog']) $(id).addEventListener('close', syncBounds);
new ResizeObserver(syncBounds).observe($('canvas'));
window.addEventListener('resize', syncBounds);
api.onState(update);
api.state().then(update).catch(showError);
