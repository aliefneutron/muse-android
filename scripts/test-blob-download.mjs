// Copyright 2026 Alief Neutron. Apache-2.0.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const assets = new URL('../src-tauri/plugins/account-session/android/src/main/assets/', import.meta.url);
const hook = readFileSync(new URL('workspace-blob-download.js', assets), 'utf8');

function documentContext() {
  const live = new Map();
  const timers = new Map();
  let seq = 0;
  const URL = {
    createObjectURL(blob) {
      const url = 'blob:https://muse.ai/' + ++seq;
      live.set(url, blob);
      return url;
    },
    revokeObjectURL(url) { live.delete(url); },
  };
  const page = {
    URL, Blob,
    setTimeout(action) { const id = ++seq; timers.set(id, action); return id; },
    clearTimeout(id) { timers.delete(id); },
    async fetch(url) {
      if (!live.has(url)) throw new TypeError('Failed to fetch');
      return new Response(live.get(url));
    },
  };
  page.window = page.top = page;
  vm.runInNewContext(hook, page);
  return { page, timers };
}

test('revoked generated image and video bytes remain available to the native listener', async () => {
  const { page } = documentContext();
  for (const type of ['image/png', 'video/mp4']) {
    const blob = new Blob(['test bytes'], { type });
    const url = page.URL.createObjectURL(blob);
    page.URL.revokeObjectURL(url);
    await assert.rejects(page.fetch(url), /Failed to fetch/);
    const captured = page.__maamTakeDownloadBlob(url);
    assert.equal(captured.type, type);
    assert.equal(await captured.text(), 'test bytes');
    assert.equal(page.__maamTakeDownloadBlob(url), undefined);
  }
});

test('unclaimed revoked data expires and previously created blobs are bounded', () => {
  const { page, timers } = documentContext();
  const urls = Array.from({ length: 9 }, () => page.URL.createObjectURL(new Blob(['sample'])));
  assert.equal(page.__maamTakeDownloadBlob(urls[0]), undefined);
  const newest = urls.at(-1);
  page.URL.revokeObjectURL(newest);
  assert.equal(timers.size, 1);
  for (const expire of timers.values()) expire();
  assert.equal(page.__maamTakeDownloadBlob(newest), undefined);
});
