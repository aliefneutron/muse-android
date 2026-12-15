# Muse Workspace — Alief Neutron

Workspace Android untuk mengelola beberapa akun Muse dengan sesi terpisah.
Modifikasi dari [Multi-Agent Account Manager v0.5.0](https://github.com/ldjx7/multi-agent-account-manager/tree/v0.5.0).

## Fitur

- Portal Proton di aplikasi: login/daftar Free, buat konfigurasi, Download `.conf`
  langsung diimpor dan disimpan terenkripsi.
- Portal Webshare dari pengaturan proxy slot: Proxy List → Copy URL langsung
  mengisi draft proxy akun. Pilih satu jika menyalin daftar, lalu tekan Simpan.
- Tema terang/gelap mengikuti palet logo, dengan pilihan Terang/Gelap/Sistem di Saya.
- Kredit Created by Alief Neutron dan tab Account dengan ikon kartu akun.
- Profil WebView terpisah untuk setiap akun Muse; tidak perlu logout saat berganti akun.
- Fitur akun, chat, grup, dan kolaborasi dari proyek asal tetap tersedia.
- Bahasa Indonesia untuk menu umum, dengan fallback bahasa Inggris untuk fitur lanjutan.
- VPN WireGuard terintegrasi: impor `.conf`, hubungkan/putuskan, cek IP dan negara.
- Nama aplikasi `Muse Workspace`, pemilik perubahan `Alief Neutron`.
- APK VPN uji memakai ID `com.aliefneutron.museworkspace.wgtest.bateyes` dan nama
  `Muse Workspace`, sehingga dapat dipasang berdampingan dengan APK lama 0.5.0/0.6.0.
- Pembaruan otomatis dari repo asal dinonaktifkan agar fork tidak tertimpa.

Aplikasi ini menggunakan Tauri 2 dan Android WebView, bukan Electron. Electron
ditujukan untuk desktop. Tidak ada kode atau aset Musenatix yang disalin.

## Satu VPN untuk semua akun

Pada versi 0.6.4, buka **Saya → VPN WireGuard → Daftar / Login Proton · Sinkron
otomatis**. Login/daftar, buka Downloads → WireGuard configuration, pilih Android
dan server US gratis yang tersedia, Create → Download. Konfigurasi yang valid
langsung disimpan terenkripsi dan layar VPN dibuka kembali. Tekan Hubungkan VPN,
setujui izin Android, lalu Cek IP. Login/CAPTCHA dan pembuatan konfigurasi tetap
dilakukan pengguna. Aplikasi tidak membeli paket atau membuat akun diam-diam.

Alternatif impor file manual tetap tersedia:

1. Unduh file WireGuard `.conf` dari akun Proton VPN milikmu melalui
   [Downloads → WireGuard configuration](https://protonvpn.com/support/wireguard-configurations).
   Pilih server Amerika Serikat yang tersedia untuk paket akunmu.
2. Di APK **Muse Workspace VPN Uji**, buka **Saya → VPN WireGuard → Impor file .conf**.
3. Tekan **Hubungkan VPN**, lalu setujui dialog VPN Android.
4. Tekan **Cek IP dan negara VPN**. Pastikan negara hasil pemeriksaan `US`.
5. Kosongkan proxy setiap slot jika ingin slot memakai VPN. Login akun pada APK uji
   dilakukan terpisah; data dan pengaturan APK lama tidak dipindahkan otomatis.

Satu tunnel khusus semua slot di APK ini; aplikasi lain, termasuk APK Muse Workspace
lama, tidak masuk tunnel. Android hanya mengizinkan satu VPN aktif pada profil
pengguna, sehingga koneksi ini menggantikan VPN lain. Proxy Webshare tetap dapat
digunakan tanpa VPN jika sudah cocok untuk akunmu.

Konfigurasi disimpan dengan AES-GCM dan Android Keystore di penyimpanan privat
yang tidak dicadangkan, serta tidak dikirim melalui JavaScript atau sinkronisasi
akun. Jangan mengunggah file `.conf` atau private key ke GitHub/chat.

Status tunnel aktif belum berarti server merespons; gunakan pemeriksaan HTTPS
IP melalui `api.country.is`, yang menerima IP publik koneksi aplikasi. Pemeriksaan
tersebut tidak menguji proxy per akun. Versi uji belum memiliki kill switch
permanen: saat VPN berhenti/dicabut, trafik dapat kembali ke jaringan biasa.
Aplikasi tidak menyediakan server atau akun Proton, dan tidak menjamin akses
regional Muse. Fitur gratis mengikuti batasan Proton dan server yang tersedia.
Sesi yang kedaluwarsa atau dicabut tetap memerlukan login ulang.

## Persyaratan dan batasan

- Login Google Webshare pada 0.6.5 memakai **Google / Chrome**, bukan WebView.
  Selesaikan login dan Copy URL di dashboard pada browser tersebut, lalu kembali
  ke aplikasi. Salinan baru diambil setelah kembali; tombol **Ambil URL** tersedia.
  Sesi browser tidak dipindahkan ke profil WebView. Login email tetap tersedia.
- Portal otomatis memerlukan WebView dengan MULTI_PROFILE, WEB_MESSAGE_LISTENER,
  dan DOCUMENT_START_SCRIPT. Jika login ditolak layanan, tersedia Browser luar;
  pada browser luar gunakan impor file atau tempel URL secara manual.
- Webshare tersedia melalui **Account → ikon pensil/pengaturan akun → Webshare**
  pada kolom proxy mandiri. URL belum diterapkan sampai pengguna menekan Simpan.
- Android 7+ sesuai minimum proyek asal, serta Android System WebView yang
  mendukung `MULTI_PROFILE`. Nomor versi Android saja tidak menjamin dukungan.
- Perbarui Android System WebView jika perangkat menolak profil terpisah.
- Login Meta di WebView dan protokol Muse harus diuji pada HP yang digunakan.
  Jika login tertanam dibatasi, proyek asal menyediakan impor cookie opsional.
  Cookie adalah kredensial: jangan unggah ke repo atau bagikan di chat.
- Fitur chat langsung, kuota, dan grup adalah implementasi pihak ketiga yang
  dapat berubah saat layanan Muse berubah. Belum diuji dengan akun Muse asli.
- Pengaturan fitur lanjutan dari upstream tetap tersedia; fitur tersebut
  tidak dijanjikan identik dengan demo video Musenatix.

## Pengembangan

Butuh Node.js 22+, Rust stable (minimum upstream 1.85), Java 17, Android SDK,
serta Android NDK. Detail upstream tersedia di README.upstream.md.

```sh
npm ci
npm run build
npm run tauri -- android init --ci --skip-targets-install
node scripts/prepare-wg-android.mjs
npm run tauri -- android build --debug --target aarch64 --apk --ci --config src-tauri/tauri.android.conf.json
```

Build web memeriksa TypeScript dan aset antarmuka. Login multiakun memerlukan
aplikasi native; `npm run dev` di browser biasa bukan pengganti APK.

## Build APK dengan GitHub Actions

Unggah folder proyek ini ke repo GitHub kamu, atau push branch lokalnya ke repo
baru. Gunakan remote milikmu; jangan push ke repo upstream.

1. Buka **Actions → WireGuard Android test APK → Run workflow**.
2. Workflow membangun APK debug ARM64 dan menjalankan unit test kebijakan konfigurasi.
3. Setelah build berhasil, unduh artifact `muse-workspace-wireguard-arm64-test`.
4. Ekstrak ZIP artifact, lalu pasang APK pada HP.

APK debug untuk pengujian. Untuk distribusi, pilih `release` dan tambahkan
repository secrets berikut dari keystore milikmu:

- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Keystore menentukan identitas pembaruan APK. Simpan cadangannya secara pribadi;
jangan commit ke repo. Workflow tidak membuat rilis publik secara otomatis.

## Lisensi dan atribusi

Copyright 2026 Alief Neutron untuk perubahan dan penambahan pada fork ini.
Copyright 2026 ldjx7 untuk kode asal. Keduanya didistribusikan dengan
[Apache-2.0](LICENSE). Lihat [NOTICE](NOTICE) dan [MODIFICATIONS.md](MODIFICATIONS.md).
Ini adalah fork dengan identitas Alief Neutron; kepemilikan seluruh kode asal
tidak dipindahkan. Tidak berafiliasi dengan Meta atau pengembang Musenatix.
Integrasi memakai library resmi `com.wireguard.android:tunnel:1.0.20260102`
berlisensi Apache-2.0. Lihat NOTICE. Tidak berafiliasi dengan Proton.

## Status validasi

Versi 0.6.6 memperbaiki antrean proxy antar-slot dan menolak fallback diam-diam
ke koneksi biasa ketika proxy akun gagal disiapkan. Pesan error tidak menampilkan
kredensial proxy. Ini tidak menjamin pemulihan gangguan atau pembatasan akses di
layanan Muse. Menu versi ini adalah Akun, Setting, Profil; VPN ada di Profil.


Versi 0.6.5 memperbaiki pengalihan/popup Google Webshare melalui Custom Tabs dan
menambahkan pengambilan URL baru dari clipboard saat kembali. Pengujian tetap
memisahkan kebijakan navigasi dari pengujian login Google asli di HP.

Versi 0.6.4 menambahkan sinkronisasi Proton dan Webshare. Build Android, 14 tes
JavaScript, serta 12 tes native lulus; integrasi layanan asli belum diuji di HP.

Versi 0.6.3 memperbarui nama launcher, kredit, tab Account, dan tema. Pergantian
tema serta persistensi pilihan diuji pada pratinjau lokal dengan bridge simulasi.
Build Android dan unit test lulus. Impor konfigurasi VPN masih manual.

Versi 0.6.2 memakai logo baru dengan latar lavender terang dan panduan unduh
konfigurasi Proton pada layar VPN. APK lokal 0.6.2 ditandatangani dengan kunci
yang sama dengan APK neon 0.6.1. Artifact CI memakai kunci runner; gunakan
keystore yang sama saat menyiapkan APK untuk memperbarui instalasi yang ada.

Build APK VPN uji 0.6.0 ARM64 dan enam unit test konfigurasi berhasil.
Versi 0.6.1 mengganti ikon memakai gambar kelelawar ungu neon pilihan pengguna; hasil build dicatat di VALIDATION.md.
Lihat VALIDATION.md untuk tautan build, ukuran, checksum, serta batasan
pemeriksaan. Koneksi VPN ke server dan akses regional Muse belum diverifikasi
dengan konfigurasi pengguna pada HP.
