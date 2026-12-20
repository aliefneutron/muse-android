# Muse Workspace PC

Aplikasi Windows dengan panel situs Muse, Dola, Google Flow, dan ChatGPT. Setiap akun memakai sesi browser yang terpisah. Saat berpindah akun, panel sebelumnya ditutup dan sesi loginnya tetap tersimpan di profil lokal.

Buka **Tambah akun**, pilih layanan, beri nama, lalu masuk lewat halaman yang tampil. **Setting → Proxy akun** mengatur proxy slot terpilih. Format yang didukung adalah URL HTTP atau HTTPS, SOCKS5 tanpa kredensial, serta format Webshare `host:port:username:password`. **Cek IP** menggunakan jalur koneksi akun yang sudah disimpan.

**Setting → Webshare** dan **Setting → Proton VPN** membuka portal di panel aplikasi dengan sesi terpisah dari akun AI. Salin alamat proxy dari Webshare lalu gunakan **Ambil URL proxy**. Unduh konfigurasi dari akun Proton bila diperlukan, kemudian sambungkan VPN melalui klien Windows. **Cek IP akun** memeriksa jalur slot setelah kembali ke panel akun tersebut.

Google membatasi login dari panel tertanam. Gunakan metode masuk lain yang tersedia untuk Webshare dan Proton. Untuk layanan AI, **Buka di browser** memakai profil Chrome atau Edge yang terpisah per slot. Sesi browser itu tidak disalin ke panel aplikasi. Pengujian aplikasi menggunakan akun contoh dan proxy uji lokal, tanpa login ke akun layanan asli.

## Build Windows x64

Gunakan Node.js 22.12 atau lebih baru.

```powershell
cd desktop-lite
npm ci
npm test
npm run build:win
```

File portable dihasilkan di `desktop-lite/dist`. Untuk menjalankan source secara lokal, gunakan `npm start`. Jika paket Electron belum mengunduh binary, jalankan `node node_modules/electron/install.js`.

Created by Alief Neutron. Lihat LICENSE dan NOTICE untuk lisensi serta atribusi.
