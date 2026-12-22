// Copyright 2026 Alief Neutron. Apache-2.0.
(() => {
  if (window !== window.top || typeof URL.createObjectURL !== 'function' ||
      typeof URL.revokeObjectURL !== 'function') return;

  const create = URL.createObjectURL;
  const revoke = URL.revokeObjectURL;
  const blobs = new Map();
  const byteLimit = 256 * 1024 * 1024;
  const revokeGraceMs = 30_000;
  let retainedBytes = 0;

  function forget(url) {
    const entry = blobs.get(url);
    if (!entry) return;
    blobs.delete(url);
    clearTimeout(entry.expiry);
    retainedBytes -= entry.blob.size;
  }

  URL.createObjectURL = function (object) {
    const url = create.call(this, object);
    if (object instanceof Blob && object.size <= byteLimit) {
      while (blobs.size >= 8 || retainedBytes + object.size > byteLimit) {
        forget(blobs.keys().next().value);
      }
      blobs.set(url, { blob: object, expiry: undefined });
      retainedBytes += object.size;
    }
    return url;
  };

  URL.revokeObjectURL = function (url) {
    revoke.call(this, url);
    const entry = blobs.get(String(url));
    if (entry && entry.expiry === undefined) {
      // Chromium revokes the URL immediately. Keep its bytes briefly because
      // Android hands the download to WebView's listener asynchronously.
      entry.expiry = setTimeout(() => forget(String(url)), revokeGraceMs);
    }
  };

  window.__maamTakeDownloadBlob = url => {
    const entry = blobs.get(url);
    if (entry?.expiry !== undefined) forget(url);
    return entry?.blob;
  };
})();
