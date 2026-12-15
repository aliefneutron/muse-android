// Copyright 2026 Alief Neutron. Licensed under Apache-2.0.
export const APP_NAME = "Muse Workspace";
export const APP_OWNER = "Alief Neutron";

export function brandText(text: string): string {
  return text.replaceAll("叠号", APP_NAME).replaceAll("Diehao", APP_NAME);
}

export function workspaceNotice(language: string): string {
  const id = language === "id";
  return `<section class="workspace-notice" aria-label="${id ? "Tentang aplikasi dan VPN" : "About this app and VPN"}">
    <strong>${APP_NAME}</strong>
    <p class="workspace-creator">Created by ${APP_OWNER}</p>
    <p>${id
      ? "Buka menu Profil → VPN WireGuard untuk login Proton, mengimpor unduhan konfigurasi secara otomatis, dan menyambungkan VPN di aplikasi ini. Kosongkan proxy akun saat menggunakan VPN. Semua akun memakai koneksi dan IP keluar yang sama; sesi login setiap akun tetap terpisah."
      : "Open Me / VPN WireGuard to import your Proton configuration and connect. Keep account proxies empty to use the VPN. All slots in this APK share the connection while keeping separate login sessions."}</p>
    <p>${id
      ? "Aplikasi ini tidak menyediakan server VPN. Periksa IP dan negara di layar VPN; akses regional Muse tetap perlu diuji. Tidak berafiliasi dengan Meta atau Proton. Login ulang mungkin diperlukan saat sesi kedaluwarsa."
      : "This app does not provide VPN servers. Check IP and country in the VPN screen; Muse regional access still requires testing. Not affiliated with Meta or Proton. Expired sessions may require signing in again."}</p>
    <small>Copyright 2026 Alief Neutron (modifications). Based on Multi-Agent Account Manager v0.5.0 · Copyright 2026 ldjx7 · Apache-2.0.</small>
  </section>`;
}
