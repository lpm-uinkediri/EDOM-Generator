# EDOM LPM – Generator Laporan EDOM per Fakultas

Aplikasi web (PWA, bisa dipasang di HP) untuk Admin LPM UIN Syekh Wasil Kediri:
menarik data **Rekap Kuesioner Per Dosen** dari SIAKAD dan membuat Laporan Hasil Penilaian EDOM per fakultas.

Repo ini hanya berisi tampilan aplikasi (disajikan GitHub Pages). Semua proses — login SIAKAD,
pengambilan data, dan pembuatan laporan — dijalankan oleh web app Google Apps Script milik LPM
yang alamatnya diatur di `config.js`.

## Fitur
1. **Masuk** dengan akun SIAKAD (username, password, captcha SIAKAD).
2. **Tarik Data**: pilih periode lalu *Tarik data* dari SIAKAD. Setiap penarikan dicatat
   (waktu dan pengguna); data tiap periode bisa dilihat, dicari, dan disaring per fakultas.
3. **Laporan**: pilih periode yang sudah ditarik, fakultas (atau semua), isi tanggal, *Buat laporan PDF*.
4. **Pengaturan**: target nilai institusi, penandatangan, logo/cap/TTD, folder output, warna grafik per fakultas.

## Berkas
| Berkas | Fungsi |
|---|---|
| `index.html`, `style.css`, `app.js` | Tampilan dan logika aplikasi |
| `config.js` | Alamat web app Apps Script (`.../exec`) |
| `manifest.webmanifest`, `sw.js`, `icons/` | Agar bisa dipasang di HP (PWA) |

## Pemasangan
1. Isi `config.js` dengan URL web app Apps Script yang berakhiran `/exec`.
2. **Settings → Pages → Deploy from a branch → `main` / root**.
3. Buka alamat GitHub Pages di HP. Chrome Android: menu ⋮ → *Install app*. Safari iOS: Share → *Add to Home Screen*.

## Memperbarui
Setiap kali mengubah berkas aplikasi, naikkan nama cache di `sw.js` (mis. `edom-lpm-v1` → `edom-lpm-v2`)
agar HP yang sudah memasang aplikasi langsung memakai versi baru.

Repo ini publik: jangan menaruh kata sandi, token, atau rahasia lain di berkas mana pun.
