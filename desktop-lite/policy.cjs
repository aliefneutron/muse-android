// Copyright 2026 Alief Neutron. Apache-2.0.
'use strict';

const services = Object.freeze({
  muse: { name: 'Muse', url: 'https://muse.ai/', mark: 'M', color: '#bba3ff', domains: ['muse.ai', 'meta.com', 'meta.ai', 'facebook.com', 'instagram.com', 'fb.com'] },
  dola: { name: 'Dola', url: 'https://www.dola.com/chat/', mark: 'D', color: '#fac285', domains: ['dola.com', 'cici.com', 'tiktok.com'] },
  flow: { name: 'Flow', url: 'https://flow.google.com/', mark: 'F', color: '#9bb9ff', domains: ['flow.google.com', 'flow.google', 'labs.google', 'labs.google.com'] },
  chatgpt: { name: 'ChatGPT', url: 'https://chatgpt.com/', mark: 'C', color: '#9adfc6', domains: ['chatgpt.com', 'openai.com'] },
});

const portals = Object.freeze({
  webshare: { name: 'Webshare', url: 'https://dashboard.webshare.io/', domains: ['webshare.io'] },
  proton: { name: 'Akun Proton VPN', url: 'https://account.protonvpn.com/', domains: ['protonvpn.com', 'account.proton.me'] },
  wireguard: { name: 'Panduan WireGuard', url: 'https://protonvpn.com/support/wireguard-manual-windows', domains: ['protonvpn.com'] },
});

function siteFor(id) {
  return Object.hasOwn(services, id) ? services[id] : null;
}

function portalFor(id) {
  return Object.hasOwn(portals, id) ? portals[id] : null;
}

function navigationKind(service, input) {
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return 'blocked';
    const host = url.hostname.toLowerCase();
    if (host === 'accounts.google.com') return 'google';
    const destination = siteFor(service) ?? portalFor(service);
    return destination?.domains.some(domain => host === domain || host.endsWith(`.${domain}`)) ? 'allowed' : 'blocked';
  } catch {
    return 'blocked';
  }
}

function parseProxy(input) {
  let text = typeof input === 'string' ? input.trim() : '';
  if (!text || text.length > 1024 || /\s/u.test(text)) throw new Error('Masukkan satu URL proxy yang valid.');
  const webshare = /^([\w.-]+):(\d+):([^:]+):(.+)$/.exec(text);
  if (webshare) {
    const [, host, port, user, password] = webshare;
    text = `http://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}`;
  }
  try {
    const endpoint = new URL(text);
    const scheme = endpoint.protocol.slice(0, -1);
    const port = Number(endpoint.port || ({ http: 80, https: 443, socks5: 1080 })[scheme]);
    if (!['http', 'https', 'socks5'].includes(scheme) || !endpoint.hostname || !Number.isInteger(port) || port < 1 || port > 65535 ||
        (endpoint.pathname && endpoint.pathname !== '/') || endpoint.search || endpoint.hash) throw new Error();
    const user = decodeURIComponent(endpoint.username);
    const password = decodeURIComponent(endpoint.password);
    if (/\p{Cc}/u.test(user + password) || (!user && password)) throw new Error();
    if (scheme === 'socks5' && (user || password)) return { unsupported: true };
    return { scheme, host: endpoint.hostname, port, user, password, rule: `${scheme}://${endpoint.hostname}:${port}` };
  } catch {
    throw new Error('Format proxy tidak valid. Gunakan URL HTTP, HTTPS, atau SOCKS5.');
  }
}

function matchesProxyAuth(proxy, challenge) {
  const normalizeHost = value => String(value ?? '').toLowerCase().replace(/^\[|\]$/g, '');
  return Boolean(proxy?.user && challenge?.isProxy && normalizeHost(challenge.host) === normalizeHost(proxy.host) && Number(challenge.port) === proxy.port);
}

function publicSlot(slot) {
  return { id: slot.id, name: slot.name, service: slot.service, proxyEnabled: slot.proxyEnabled, proxyConfigured: Boolean(slot.encryptedProxy) };
}

module.exports = { services, siteFor, portalFor, navigationKind, parseProxy, matchesProxyAuth, publicSlot };
