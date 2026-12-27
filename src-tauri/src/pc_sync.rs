// Copyright 2026 Alief Neutron. Apache-2.0.
use crate::platform::ImportedCookieSpec;
use crate::storage::AccountRecord;
use crate::sync_bundle::SyncBundlePayload;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::path::Path;
use std::time::Duration;
use url::Url;

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PcPairing {
  pub version: u32,
  pub name: String,
  pub url: String,
  pub token: String,
  pub passphrase: String,
}

#[derive(Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PcLink {
  pub pairing: Option<PcPairing>,
  pub records: BTreeMap<String, String>,
  pub cookies: BTreeMap<String, String>,
  pub last_sync_at: u64,
}

#[derive(Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PcSyncStatus {
  pub paired: bool,
  pub pc_name: String,
  pub connected: bool,
  pub last_sync_at: u64,
  pub message: String,
}

pub struct PcSyncRuntime {
  pub link: PcLink,
  pub status: PcSyncStatus,
}

impl PcSyncRuntime {
  pub fn load(directory: &Path) -> Self {
    let link: PcLink = std::fs::read(directory.join("workspace-pc-link.json"))
      .ok().and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or_default();
    let status = PcSyncStatus {
      paired: link.pairing.is_some(),
      pc_name: link.pairing.as_ref().map(|p| p.name.clone()).unwrap_or_default(),
      last_sync_at: link.last_sync_at,
      message: if link.pairing.is_some() { "Menunggu PC di Wi-Fi yang sama." } else { "Belum terhubung ke PC." }.into(),
      connected: false,
    };
    Self { link, status }
  }
}

pub fn save(directory: &Path, link: &PcLink) -> Result<(), String> {
  let file = directory.join("workspace-pc-link.json");
  let temporary = directory.join("workspace-pc-link.json.tmp");
  let bytes = serde_json::to_vec(link).map_err(|_| "Pengaturan sinkronisasi tidak valid.")?;
  std::fs::write(&temporary, bytes).map_err(|_| "Pengaturan sinkronisasi tidak dapat disimpan.")?;
  std::fs::rename(temporary, file).map_err(|_| "Pengaturan sinkronisasi tidak dapat disimpan.".to_string())
}

pub fn parse_pairing(code: &str) -> Result<PcPairing, String> {
  let encoded = code.trim().strip_prefix("muse-workspace://pair?data=")
    .filter(|value| value.len() <= 4096).ok_or("Pindai QR dari menu Sinkron Android di Muse Workspace PC.")?;
  let raw = URL_SAFE_NO_PAD.decode(encoded).map_err(|_| "QR pemasangan tidak valid.")?;
  let pairing: PcPairing = serde_json::from_slice(&raw).map_err(|_| "QR pemasangan tidak valid.")?;
  let url = Url::parse(&pairing.url).map_err(|_| "Alamat PC tidak valid.")?;
  let ip = url.host_str().and_then(|host| host.parse::<std::net::Ipv4Addr>().ok());
  if pairing.version != 1 || pairing.name.len() > 128 || pairing.token.len() != 43 || pairing.passphrase.len() != 43
    || URL_SAFE_NO_PAD.decode(&pairing.token).map(|b| b.len()).ok() != Some(32)
    || URL_SAFE_NO_PAD.decode(&pairing.passphrase).map(|b| b.len()).ok() != Some(32)
    || url.scheme() != "http" || url.path() != "/workspace-sync" || url.port().is_none()
    || !url.username().is_empty() || url.password().is_some() || url.query().is_some() || url.fragment().is_some()
    || !ip.is_some_and(|ip| ip.is_private())
  {
    return Err("QR harus berasal dari PC di jaringan lokal yang sama.".into());
  }
  Ok(pairing)
}

fn fingerprint(value: serde_json::Value) -> String {
  format!("{:x}", Sha256::digest(value.to_string().as_bytes()))
}

pub fn account_fingerprint(account: &AccountRecord) -> String {
  fingerprint(serde_json::json!([
    account.alias, account.auto_alias, account.timezone.as_deref().unwrap_or(""),
    account.proxy_url.as_deref().unwrap_or(""), account.proxy_disabled,
  ]))
}

pub fn cookie_fingerprint(cookies: &[ImportedCookieSpec]) -> String {
  let mut values = cookies.iter().map(|cookie| serde_json::json!([
    cookie.name, cookie.value, cookie.domain.trim_start_matches('.').to_ascii_lowercase(),
    if cookie.path.is_empty() { "/" } else { cookie.path.as_str() },
  ])).collect::<Vec<_>>();
  values.sort_by_key(|value| value.to_string());
  fingerprint(serde_json::Value::Array(values))
}

pub async fn exchange(pairing: &PcPairing, payload: &SyncBundlePayload) -> Result<SyncBundlePayload, String> {
  let encrypted = crate::sync_bundle::encrypt_sync_bundle(payload, &pairing.passphrase)
    .map_err(|_| "Paket akun tidak dapat disiapkan.")?;
  let client = reqwest::Client::builder().no_proxy().redirect(reqwest::redirect::Policy::none())
    .timeout(Duration::from_secs(10)).build().map_err(|_| "Koneksi lokal tidak dapat disiapkan.")?;
  let response = client.post(&pairing.url).bearer_auth(&pairing.token)
    .header("Content-Type", "application/json").body(encrypted).send().await
    .map_err(|_| "PC belum terjangkau. Pastikan kedua aplikasi terbuka dan Wi-Fi sama.")?;
  if !response.status().is_success() {
    return Err("PC menolak pemasangan. Buka QR terbaru di Muse Workspace PC.".into());
  }
  if response.content_length().is_some_and(|size| size > crate::sync_bundle::MAX_SYNC_BODY_BYTES as u64) {
    return Err("Paket akun dari PC terlalu besar.".into());
  }
  let bytes = response.bytes().await.map_err(|_| "Paket akun dari PC tidak lengkap.")?;
  if bytes.len() > crate::sync_bundle::MAX_SYNC_BODY_BYTES { return Err("Paket akun dari PC terlalu besar.".into()); }
  let text = std::str::from_utf8(&bytes).map_err(|_| "Paket akun dari PC tidak valid.")?;
  let payload = crate::sync_bundle::decrypt_sync_bundle(text, &pairing.passphrase)
    .map_err(|_| "Paket akun dari PC tidak dapat dibuka.")?;
  if payload.accounts.len() > 100 || payload.accounts.iter().any(|a| !a.provider_id.is_workspace_web()) {
    return Err("Daftar akun dari PC tidak valid.".into());
  }
  Ok(payload)
}
