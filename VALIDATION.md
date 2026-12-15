# Hasil pemeriksaan

## Perbaikan Google Webshare 0.6.5 — 15 Desember 2026

- Penyebab pada 0.6.4: popup dimatikan dan navigasi keluar domain dashboard
  ditolak. Google OAuth juga tidak mendukung embedded WebView; rujukan:
  https://support.google.com/faqs/answer/12284343?hl=en.
- Alur diubah menjadi Custom Tabs untuk seluruh sesi Webshare/Google, dengan
  Chrome diutamakan. Cookie browser tidak dipindahkan ke WebView.
- Clipboard baru setelah browser dibuka diambil saat jendela aplikasi kembali
  fokus; clipboard lama tidak otomatis dibaca/diimpor. Tombol Ambil URL disediakan.
- Build sumber `b04557f4b113c5bec3ddc913069614cfedc5fa2e` berhasil:
  https://github.com/aliefneutron/muse-workspace/actions/runs/49448253502
- Empat belas tes JavaScript dan empat belas tes native lulus, termasuk
  pengenalan Google OAuth dan pemeriksaan waktu salinan clipboard.
- APK: `Muse-Workspace-0.6.5-Google-Login-Fix-arm64-test.apk`, 72.768.821 byte.
- SHA-256 akhir: `acce23eba0c9b44039563a6b3dcd291c4354e766c30a609abee6011900010ab0`.
- Paket tetap `com.aliefneutron.museworkspace.wgtest.bateyes`, versi 0.6.5 (6005),
  label Muse Workspace, ABI arm64-v8a. Query CustomTabsService/Chrome dan kode
  pengalihan Google/clipboard terverifikasi di APK.
- Archive/raw APK CI diverifikasi sebelum penandatanganan lokal. Signature,
  sertifikat yang sama dengan 0.6.1–0.6.4, dan alignment 16 KiB lulus.
- Kedua skrip portal yang ada tetap cocok dengan sumbernya.
- HP tidak terdeteksi lewat ADB. Login Google nyata dan alur kembali dari
  Chrome/clipboard masih memerlukan pengujian pengguna di perangkat.

## Proton + Webshare Sync 0.6.4 — verifikasi 15 Desember 2026

- Build sumber `6e05ab8e6cdf477a00113578b43d0193b285d413` berhasil:
  https://github.com/aliefneutron/muse-workspace/actions/runs/49297518090
- Empat belas pengujian JavaScript lulus untuk unduhan Proton (blob, klik,
  HTTPS, data URL, batas ukuran/origin) dan Copy URL Webshare.
- Dua belas unit test native lulus: validasi WireGuard (6), origin/label unduhan
  Proton (3), serta origin dan format proxy Webshare (3).
- Pratinjau browser lokal dengan bridge simulasi membuktikan tombol Webshare
  mengisi kolom proxy slot yang dipilih, menjaga nama slot, dan tetap memerlukan
  Simpan. Tidak memakai akun/kredensial layanan asli.
- Portal Proton dan Webshare memakai profil WebView terpisah, jembatan pesan
  origin/main-frame dibatasi, dan seluruh file unduhan divalidasi sebelum disimpan.
- Kedua skrip portal di APK akhir cocok dengan sumber yang diuji; kedua activity
  terdaftar di manifest. Konfigurasi pribadi pengguna tidak disertakan di APK.
- Paket tetap `com.aliefneutron.museworkspace.wgtest.bateyes`, nama launcher
  Muse Workspace, versi 0.6.4 (6004), ABI arm64-v8a.
- APK ditandatangani lokal dengan kunci 0.6.1. Signature dan alignment 16 KiB lulus.
- Sertifikat: `c0e700498feebc13458129c9bb31a1eb66cf73f00473a771a01622e547530953`.
- APK: `Muse-Workspace-0.6.4-Proton-Webshare-Sync-arm64-test.apk`, 72.768.821 byte.
- SHA-256 akhir: `0ab0d4fae49979f0f4727d500a131a1179488c3927aa05c1e97cf79cc7fbeeb9`.
- Checksum artifact CI diverifikasi sebelum signing ulang. Percobaan signing
  pertama terhenti akibat disk penuh; file tidak lengkap dibuang, lalu signing
  dan verifikasi ulang berhasil setelah arsip sementara dibersihkan.
- HP tidak terdeteksi lewat ADB. Login/CAPTCHA asli, unduhan Proton nyata,
  Copy URL Webshare nyata, serta koneksi keluar belum diuji pada HP. Kebijakan
  layanan atau pembatasan WebView bisa memerlukan browser luar/impor manual.

## Nama, kredit, Account, tema terang/gelap 0.6.3 — 14 Desember 2026

- Sumber build `7115819d09122c62c3c3cff7564f142627867e3f` berhasil:
  https://github.com/aliefneutron/muse-workspace/actions/runs/49292865992
- TypeScript/Vite, kompilasi Rust/Kotlin/APK dan enam unit test konfigurasi lulus.
- Browser lokal memakai bundel produksi yang sama dengan bridge native simulasi
  dan data kosong. Pilihan Terang/Gelap diuji melalui tombol, palet latar berubah
  sesuai mode, pilihan Gelap bertahan setelah reload. Tab Account dan ikon kartu
  akun serta Created by Alief Neutron terverifikasi pada DOM dan screenshot.
- Ini pemeriksaan antarmuka; bukan pengujian akun/VPN asli di browser.
- Nama launcher hasil aapt adalah Muse Workspace, versionCode 6003 (0.6.3),
  paket tetap `com.aliefneutron.museworkspace.wgtest.bateyes`, ABI arm64-v8a.
- APK akhir memakai keystore 0.6.1; signature dan alignment 16 KiB lulus.
- Sertifikat: `c0e700498feebc13458129c9bb31a1eb66cf73f00473a771a01622e547530953`.
- Berkas: `Muse-Workspace-0.6.3-arm64-test.apk`, 72.735.893 byte.
- SHA-256 akhir: `94ef93e31ad90cfa3d477234e3b5f9d5fd9cc79e061c29c392087f5f63b8d0b9`.
- Kredit pembuat dan preferensi tema native ditemukan di DEX; bundel aplikasi
  native berubah dari 0.6.2. Checksum artifact CI diverifikasi sebelum signing ulang.
- HP tidak terdeteksi lewat ADB; instalasi, tampilan native VPN, serta tunnel/IP
  belum diuji ulang di perangkat. Pendaftaran Proton dan impor unduhan otomatis
  belum termasuk; impor `.conf` tetap manual.

## Logo latar terang dan panduan Proton 0.6.2 — 14 Desember 2026

- Gambar referensi pengguna disimpan di `design/logo-reference.jpeg`; imagegen
  mengganti latar menjadi lavender terang. Aset launcher dan logo aplikasi
  diperbarui, termasuk warna latar adaptive icon `#F4F1FF`.
- Build sumber `626c23f21ff1b2460379affbf20bacb0bc70c792` berhasil:
  https://github.com/aliefneutron/muse-workspace/actions/runs/49229999881
- TypeScript/Vite, Rust/Kotlin/APK, serta enam unit test konfigurasi lulus.
- APK akhir ditandatangani ulang lokal memakai keystore 0.6.1 yang disimpan
  di luar repo. Signature v2/v3 dan alignment 16 KiB berhasil diverifikasi.
- Sertifikat cocok dengan APK neon 0.6.1:
  `c0e700498feebc13458129c9bb31a1eb66cf73f00473a771a01622e547530953`.
- Paket tetap `com.aliefneutron.museworkspace.wgtest.bateyes`; versionCode naik
  menjadi 6002. Identitas paket/signature memungkinkan pembaruan 0.6.1 tanpa
  menghapus data, tetapi instalasi pembaruan belum diuji pada HP.
- Berkas akhir: `Muse-Workspace-Light-Bat-0.6.2-arm64-test.apk`, 72.735.893 byte.
- SHA-256 akhir: `a16bc4ab49df8d15060ddabdf4b774388553b0fdff3e8f23342c2eafd37f7c44`.
- Checksum artifact CI diverifikasi sebelum signing ulang. Checksum APK akhir
  berbeda dari artifact CI karena menggunakan kunci 0.6.1.
- Semua 15 PNG launcher di APK akhir cocok piksel demi piksel dengan aset baru;
  bentuk berwarna tetap berada di dalam masker lingkaran adaptive icon.
- Petunjuk dan tombol akun Proton ditambahkan pada layar VPN, mengikuti
  https://protonvpn.com/support/wireguard-configurations.
- HP tidak terdeteksi lewat ADB. Koneksi Proton dan IP keluar belum diuji
  dengan konfigurasi pengguna.

## Logo kelelawar ungu neon 0.6.1 — 14 Desember 2026

- Logo memakai PNG yang diberikan pengguna, disalin tanpa perubahan ke
  `public/logos/app-logo-source.png`. Ikon persegi memakai contain; gambar
  foreground adaptif menjaga proporsi dan seluruh sayap dalam masker lingkaran.
- Sumber build: `30da6a28bcbfb87b5fe54f13f95a41017165bd08`.
- Build Rust/Kotlin/APK dan enam unit test berhasil:
  https://github.com/aliefneutron/muse-workspace/actions/runs/49218842617
- APK: `Muse-Workspace-Neon-Bat-0.6.1-arm64-test.apk`, 72.116.434 byte.
- SHA-256: `9f0dc2b1cd0f8836a8d7ff89945074a956f1cb761452826c156547853373c585`.
- Paket `com.aliefneutron.museworkspace.wgtest.bateyes`, versi 0.6.1 (6001),
  label Muse Workspace VPN Uji, ABI arm64-v8a.
- Checksum archive artifact dan APK, signature v2, serta alignment 16 KiB lulus.
- Seluruh 15 PNG launcher di dalam APK cocok piksel demi piksel dengan aset
  sumber pada lima kepadatan layar, termasuk foreground adaptif.
- Sumber logo asli cocok SHA-256 dengan gambar pengguna. PNG menu Saya dan
  favicon berbentuk persegi; tidak meregangkan gambar persegi panjang.
- Cadangan kunci debug terenkripsi berhasil didekripsi lokal. Sertifikat
  cadangan cocok dengan signer APK:
  `c0e700498feebc13458129c9bb31a1eb66cf73f00473a771a01622e547530953`.
- Kunci privat dan keystore tidak dimasukkan ke repo atau paket sumber.
- APK dipasang berdampingan dengan versi sebelumnya; akun lama tidak
  dipindahkan otomatis. HP tidak terdeteksi melalui ADB, sehingga tampilan
  launcher dan koneksi VPN belum diuji ulang pada perangkat.

## WireGuard 0.6.0 — 14 Desember 2026

- Sumber build: `067be50978e7817473b3383af134d897bbffcf1f`.
- GitHub Actions berhasil setelah percobaan pertama terkena pembatasan unduhan
  dependensi HTTP 429:
  https://github.com/aliefneutron/muse-workspace/actions/runs/49213591036
- Kompilasi Rust/Kotlin, build APK debug ARM64, dan pemeriksaan signature v2 lulus.
- Enam unit test konfigurasi lulus: pembatasan aplikasi, rute full tunnel, DNS dan
  endpoint wajib, ukuran maksimum, penyamaran private key pada error, rute IPv6.
- Checksum archive artifact serta APK yang diunduh diverifikasi lokal.
- APK: `Muse-Workspace-WireGuard-0.6.0-arm64-test.apk`, 70.402.018 byte.
- SHA-256: `5b432cb3286a04f918e524bd81c6324039446f810f9f60a5f9ad198dc23c936a`.
- Paket `com.aliefneutron.museworkspace.wgtest`, label `Muse Workspace VPN Uji`,
  API minimum 24, ABI arm64-v8a; library native `libwg-go.so` ada di APK.
- APK memakai kunci debug uji. APK lama dan data akun/proxynya tidak dihapus.
- Belum diuji koneksi server/handshake, IP keluar, atau akses Muse melalui VPN:
  belum ada file konfigurasi pengguna, dan HP tidak terdeteksi lewat ADB saat
  build selesai. Lulus build/unit test tidak membuktikan fungsi VPN di HP.
- Pengguna melaporkan proxy Webshare berhasil; laporan tersebut terpisah dari
  validasi fitur VPN baru.

Catatan berikut mendokumentasikan APK lama 0.5.0.

Pemeriksaan sumber: 13 Desember 2026. Verifikasi APK: 14 Desember 2026 (Asia/Jakarta).

## Lolos

- `npm ci --no-audit --no-fund` pada Node.js 22.17.1.
- `npm run build`: TypeScript dan bundel produksi Vite.
- Pemeriksaan bahasa default Indonesia, label Bahasa, interpolasi nama akun,
  escaping HTML, pergantian bahasa Inggris/Mandarin, judul, dan ID paket.
- 90 entri terjemahan Indonesia cocok dengan teks Inggris upstream.
- Guard pembaruan fork diperiksa mendahului akses jaringan dan instalasi.
- YAML workflow Android berhasil diparse; opsi CLI Android `--debug`, `--apk`,
  `--ci`, dan `--config` diperiksa pada CLI Tauri yang terpasang.
- `git diff --check`.
- LICENSE sama dengan LICENSE upstream pada tag v0.5.0.

## APK uji berhasil dibuat

- Kompilasi Rust/Kotlin dan build Android berhasil melalui GitHub Actions:
  https://github.com/aliefneutron/muse-workspace/actions/runs/49122990988
- APK universal diperkecil dengan menghapus simbol debug native, lalu di-align
  dan ditandatangani ulang memakai kunci uji. Pemeriksaan signature v2/v3 dan
  alignment 16 KiB berhasil:
  https://github.com/aliefneutron/muse-workspace/actions/runs/49124442418
- Ukuran APK uji: 139.656.256 byte (sekitar 140 MB).
- Paket: com.aliefneutron.museworkspace, label: Muse Workspace, Android API 24+.
- ABI: arm64-v8a, armeabi-v7a, x86, x86_64.
- Checksum artifact dan APK hasil unduhan telah diverifikasi.
- SHA-256 APK: a61f4d62b4155a54fdfa48140076929cd356f81c868782089d9b1cb9c8a5f826.
- APK menggunakan kunci uji, bukan kunci distribusi pribadi Alief Neutron.

## Belum diverifikasi
- Login akun Muse asli, persistensi sesi setelah aplikasi ditutup/dibuka,
  pergantian dua akun pada perangkat, dan kompatibilitas WebView HP.
- Lokasi IP Amerika dan rute satu VPN untuk seluruh trafik aplikasi.
- Kuota, media, grup, dan alur pembagian tugas terhadap layanan Muse saat ini.

Jangan menafsirkan build web yang lolos sebagai bukti bahwa login native,
VPN, atau fitur protokol Muse sudah berjalan di Android.

## Pemeriksaan perangkat setelah build APK

1. Sambungkan satu VPN Android ke AS; sertakan aplikasi pada rutenya.
2. Tambah dua akun Muse yang berbeda. Pastikan akun A dan B tetap berbeda
   saat berpindah dan setelah aplikasi ditutup/dibuka kembali.
3. Pastikan Pengaturan menampilkan Muse Workspace, Alief Neutron, dan panduan VPN.
4. Uji pengiriman pesan serta penerimaan balasan pada kedua akun.
