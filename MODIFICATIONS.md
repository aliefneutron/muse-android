# Perubahan oleh Alief Neutron

Copyright 2026 Alief Neutron. Apache-2.0.

Dasar: ldjx7/multi-agent-account-manager v0.5.0, commit
`567e7635519c7422551a7db1fca097a3830c3a45`.

- Identitas aplikasi menjadi Muse Workspace; paket instalasi dan direktori data terpisah.
- Pilihan bahasa Indonesia untuk menu umum, dengan fallback bahasa Inggris.
- Keterangan satu VPN Android untuk semua akun dan atribusi di Pengaturan.
- Pemeriksaan dan instalasi pembaruan dari upstream dinonaktifkan pada fork.
- Nama aplikasi Android mengikuti konfigurasi produk pada semua bahasa.
- Workflow build Android khusus fork, default APK debug tanpa rahasia penandatanganan.
- README Indonesia serta petunjuk build, batasan, dan atribusi.

Perubahan pada berkas sumber diberi komentar “Modified by Alief Neutron”.
Konfigurasi JSON dicatat di sini: `package.json`, `package-lock.json`,
`src-tauri/tauri.conf.json`. `index.html` diberi komentar perubahan.
Lisensi Apache-2.0 asal tidak diganti. Kode upstream tidak diklaim sebagai
karya asli Alief Neutron.

APK uji diperkecil dengan scripts/compact-apk.py dan workflow compact-apk.yml.
Simbol debug native dihapus; DEX, manifest, dan resource aplikasi diperiksa
agar identik. APK di-align ulang dan ditandatangani dengan kunci debug uji.

## VPN uji 0.6.0

- Integrasi library tunnel resmi WireGuard dan layanan foreground Android.
- Layar native pada menu Saya untuk impor `.conf`, izin VPN, hubungkan/putuskan,
  status tunnel, serta pemeriksaan IP dan negara melalui HTTPS.
- Validasi full tunnel satu peer, DNS wajib, rute IPv6 konsisten, dan pembatasan
  tunnel ke paket aplikasi sendiri; aturan aplikasi dari impor tidak dipakai.
- Penyimpanan konfigurasi privat memakai Android Keystore/AES-GCM, terpisah dari
  JavaScript, sinkronisasi akun, dan backup.
- APK uji ARM64 terpisah (`com.aliefneutron.museworkspace.wgtest`) agar tidak
  menimpa data APK sebelumnya. Tidak menyertakan server/akun Proton.
- Unit test validasi konfigurasi dan workflow WireGuard Android test APK.

## Logo kelelawar ungu neon 0.6.1

- Gambar PNG yang diberikan pengguna dipakai sebagai logo aplikasi. Seluruh
  sayap dipertahankan dengan penyesuaian ukuran contain untuk ikon persegi.
- Ikon launcher/adaptive Android, favicon, menu Saya, serta aset desktop/iOS
  memakai gambar yang sama. Berkas PNG sumber disalin tanpa perubahan.
- Logo vektor rancangan sebelumnya diganti oleh gambar pilihan pengguna.
- Backup kunci debug dienkripsi menggunakan sertifikat publik; private key
  dekripsi disimpan lokal di luar repo.
- Paket `com.aliefneutron.museworkspace.wgtest.bateyes` dipasang berdampingan
  dengan 0.6.0 yang kunci ujinya tidak disimpan. Data akun tidak dipindahkan otomatis.

## Logo latar terang 0.6.2

- Gambar referensi baru pengguna disimpan di `design/logo-reference.jpeg`.
  Latar hitam diganti menjadi lavender sangat terang melalui imagegen;
  gambar hasil edit menjadi sumber ikon dan logo aplikasi.
- Warna latar adaptive icon Android dan ikon iOS menjadi `#F4F1FF`.
- Petunjuk mendapatkan konfigurasi WireGuard dan tombol menuju akun Proton
  ditambahkan pada layar VPN.
- APK akhir ditandatangani ulang lokal dengan kunci 0.6.1 yang telah dicadangkan,
  agar dapat memperbarui APK neon 0.6.1 dengan paket yang sama.

## Identitas dan tema 0.6.3

- Nama launcher menjadi Muse Workspace. Paket dan kunci APK lokal tetap sama.
- Created by Alief Neutron tampil pada profil Saya, keterangan aplikasi,
  dan layar VPN native.
- Tab Contact menjadi Account dengan ikon kartu akun, termasuk judul halaman.
- Palet lavender/cyan/ungu/magenta tersedia untuk tema terang dan gelap;
  tombol Terang/Gelap/Sistem di menu Saya menyimpan pilihan pengguna.
- Layar VPN mengikuti tema yang dipilih ketika dibuka dari pengelola akun.

## Proton Sync 0.6.4

- Browser Proton native di dalam aplikasi: login/pendaftaran Free dan halaman
  Downloads resmi dengan profil WebView terpisah dari slot Muse.
- Unduhan `.conf` melalui blob, HTTPS satu origin, atau data URL ditangkap,
  dibatasi ukurannya, divalidasi sebagai WireGuard dan disimpan terenkripsi.
- Setelah berhasil, kembali otomatis ke layar VPN dan perbarui label konfigurasi.
  Pengguna tetap menekan Hubungkan VPN dan menyetujui izin Android sendiri.
- Jembatan unduhan dibatasi ke main frame origin HTTPS akun Proton VPN yang tepat;
  tidak membaca form login atau mengirim private key melalui IPC Tauri.
- Pengujian mekanisme unduhan JavaScript dan kebijakan origin native ditambahkan.
- Portal Webshare terpisah di pengaturan proxy akun: Copy URL pada Proxy List
  mengisi draft proxy, termasuk pemilihan satu proxy dari daftar kecil. Pengguna
  tetap menekan Simpan; kredensial dikirim hanya ke pengelola lokal pemanggil.
- Clipboard proxy diberi penanda sensitif Android. Salinan email/password/OTP
  biasa tidak diteruskan melalui pengait Webshare.

## Perbaikan login Google Webshare 0.6.5

- Login Google Webshare memakai browser Custom Tabs (Chrome diutamakan), karena
  OAuth Google tidak didukung di WebView. Seluruh alur Webshare dimulai di sesi
  browser tersebut; cookie browser tidak disalin ke profil WebView.
- Popup pengguna dan navigasi ke akun Google dialihkan ke alur browser ini.
- Setelah Copy URL di browser dan kembali ke aplikasi, clipboard baru divalidasi
  lalu diteruskan ke draft proxy slot. Clipboard lama tidak otomatis diimpor.
- Tombol Ambil URL disediakan untuk mengambil salinan secara eksplisit. Login
  email dan penangkapan Copy URL pada WebView tetap tersedia.
- Pesan kesalahan jaringan/sertifikat tidak ditimpa oleh pesan halaman selesai.


## 0.6.6 — Proxy session correction (Alief Neutron)

- Serialize process-wide Android WebView proxy changes and associate releases with the owning Activity; obsolete callbacks cannot load another slot.
- Block loading and show a credential-free error when configured proxy resolution, bridge setup, or WebView proxy application fails. Main-page connection failures through a configured proxy also return an error to the manager.
- Disable Refresh until route setup completes. An uncertain timed-out WebView operation requires an app restart rather than overlapping another override.
- Keep UUID profiles, cookies, VPN settings, and simplified account menus intact.
- Restore the Tauri development port to 1420 with a strict port and local binding by default.
- Add native regression tests for late destruction, concurrent switches, switching to direct routing, failed setup, closed slots, and synchronous backend exceptions.
