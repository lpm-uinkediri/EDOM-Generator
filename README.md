# EDOM LPM – Generator Laporan EDOM per Fakultas

Aplikasi web (PWA, bisa dipasang di HP) untuk Admin LPM UIN Syekh Wasil Kediri:
menarik data **Rekap Kuesioner Per Dosen** dari SIAKAD dan membuat Laporan Hasil Penilaian EDOM per fakultas.

Repo ini hanya berisi tampilan aplikasi (disajikan GitHub Pages). Semua proses — login SIAKAD,
pengambilan data, dan pembuatan laporan — dijalankan oleh web app Google Apps Script milik LPM
yang alamatnya diatur di `config.js`.

## Fitur
1. **Data**: unggah file *Rekap Hasil Kuesioner Dosen* dari SIAKAD (Format EXCEL) **tanpa diganti namanya**,
   mis. `20261210142104_-_rekap_kuesioner_per_dosen.xls`.
   - Periode dan cakupan (Perguruan Tinggi/Fakultas/Program Studi) dibaca dari isi file; dengan atau tanpa KOP sama saja.
   - Waktu ekspor diambil dari nama file (`20261210142104` = 10 Des 2026 14.21.04 WIB) dan dicatat bersama waktu unggah.
   - File cakupan *UIN KEDIRI* mengganti seluruh data periode itu; file fakultas/prodi hanya mengganti prodi yang ada di file.
   - Per periode hanya disimpan **satu waktu ekspor terakhir**. File dengan waktu ekspor sama (sudah pernah diunggah)
     atau lebih lama ditolak; file lebih baru diterima walau hanya untuk fakultas/prodi tertentu.
   - Data tiap periode bisa dilihat, dicari, dan disaring per fakultas.
2. **Laporan**: pilih periode yang sudah diunggah, fakultas (atau semua), isi tanggal, *Buat laporan PDF*.
3. **Pengaturan**: target nilai institusi, penandatangan, logo/cap/TTD, folder output, warna grafik per fakultas.

Saat ini aplikasi **tanpa login**: siapa pun yang tahu alamatnya bisa mengunggah data dan membuat laporan.

## Berkas
| Berkas | Fungsi |
|---|---|
| `index.html`, `style.css`, `app.js` | Tampilan dan logika aplikasi |
| `parser.js` | Pembaca file laporan SIAKAD (tabel, periode, cakupan, waktu dari nama file) |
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
