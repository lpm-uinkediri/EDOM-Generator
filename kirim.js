/**
 * Bookmarklet "Kirim ke EDOM" — dijalankan di tab SIAKAD yang sudah login.
 * Mengambil Rekap Kuesioner Per Dosen (seluruh UIN) memakai sesi SIAKAD
 * pengguna, membacanya, lalu mengirim datanya ke backend EDOM.
 * Dimuat oleh bookmarklet yang mengisi window.EDOM_KUNCI dan window.EDOM_API.
 */
(function () {
  'use strict';

  const BASE = (document.currentScript && document.currentScript.src || '').replace(/kirim\.js.*$/, '');
  const KUNCI = window.EDOM_KUNCI;
  const API = window.EDOM_API;
  const ID = 'edom-kirim-panel';

  // ---------------- Panel ----------------
  const lama = document.getElementById(ID);
  if (lama) lama.remove();

  const panel = document.createElement('div');
  panel.id = ID;
  panel.setAttribute('style', [
    'position:fixed', 'top:16px', 'right:16px', 'z-index:2147483647', 'width:340px', 'max-width:calc(100vw - 32px)',
    'background:#fff', 'color:#1f2a25', 'border:1px solid #cfe6da', 'border-radius:12px',
    'box-shadow:0 8px 30px rgba(0,0,0,.2)', 'font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif'
  ].join(';'));
  panel.innerHTML =
    '<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;background:#0b5e3f;color:#fff;border-radius:12px 12px 0 0">' +
    '<strong>Kirim data ke EDOM LPM</strong>' +
    '<button type="button" data-tutup style="background:none;border:0;color:#fff;font-size:18px;cursor:pointer" aria-label="Tutup">&times;</button></div>' +
    '<div data-isi style="padding:14px"></div>';
  document.body.appendChild(panel);
  panel.querySelector('[data-tutup]').onclick = function () { panel.remove(); };
  const isi = panel.querySelector('[data-isi]');

  function tampil(html) { isi.innerHTML = html; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pesan(teks, jenis) {
    const warna = jenis === 'err' ? '#c0392b' : jenis === 'ok' ? '#0b5e3f' : '#66736d';
    return '<p style="margin:10px 0 0;color:' + warna + ';white-space:pre-line">' + esc(teks) + '</p>';
  }
  const tombol = 'width:100%;margin-top:12px;padding:10px;border:0;border-radius:8px;background:#0b5e3f;color:#fff;font-weight:600;cursor:pointer';

  // ---------------- Pemeriksaan awal ----------------
  if (!KUNCI || !API) {
    tampil(pesan('Bookmarklet tidak lengkap. Pasang ulang dari aplikasi EDOM.', 'err'));
    return;
  }
  if (!/sia\.(iain|uin)kediri\.ac\.id$/.test(location.hostname)) {
    tampil(pesan('Buka SIAKAD (sia.iainkediri.ac.id) dan login sebagai Admin LPM, lalu klik bookmark ini lagi.', 'err'));
    return;
  }

  function muatParser() {
    if (window.EdomParser) return Promise.resolve();
    return new Promise(function (res, rej) {
      const s = document.createElement('script');
      s.src = BASE + 'parser.js?v=' + Date.now();
      s.onload = res;
      s.onerror = function () { rej(new Error('Gagal memuat pembaca data dari aplikasi EDOM.')); };
      document.head.appendChild(s);
    });
  }

  // ---------------- Ambil daftar periode dari form SIAKAD ----------------
  tampil(pesan('Memeriksa akses SIAKAD\u2026'));
  Promise.all([muatParser(), fetch('/siakad/siakad/repp_rekapkueperdosen', { credentials: 'same-origin' }).then(function (r) { return r.text(); })])
    .then(function (hasil) {
      const doc = new DOMParser().parseFromString(hasil[1], 'text/html');
      const selPeriode = doc.getElementById('idperiode');
      const selUnit = doc.getElementById('idunit');
      if (!doc.getElementById('form_repp') || !selPeriode || !selUnit) {
        tampil(pesan('Akun SIAKAD di tab ini belum bisa membuka laporan Rekap Kuesioner Per Dosen.\n' +
          'Login sebagai Admin LPM (pilih role Admin LPM), lalu klik bookmark ini lagi.', 'err'));
        return;
      }
      const opsi = Array.prototype.map.call(selPeriode.options, function (o) {
        return '<option value="' + esc(o.value) + '"' + (o.selected ? ' selected' : '') + '>' + esc(o.textContent.trim()) + '</option>';
      }).join('');
      tampil(
        '<label style="display:block;font-weight:600">Periode' +
        '<select data-periode style="display:block;width:100%;margin-top:4px;padding:8px;border:1px solid #c8d1cc;border-radius:8px;font:inherit">' + opsi + '</select></label>' +
        '<p style="margin:8px 0 0;color:#66736d;font-size:12px">Data seluruh UIN (' + esc(selUnit.options[0].textContent.trim()) + ') akan dikirim. ' +
        'Data periode yang sama di aplikasi akan diganti.</p>' +
        '<button type="button" data-kirim style="' + tombol + '">Kirim</button><div data-hasil></div>');
      isi.querySelector('[data-kirim]').onclick = function () {
        kirim(isi.querySelector('[data-periode]').value, selUnit.options[0].value, this);
      };
    })
    .catch(function (e) { tampil(pesan(e.message, 'err')); });

  // ---------------- Tarik laporan & kirim ----------------
  function kirim(idperiode, idunit, btn) {
    const out = isi.querySelector('[data-hasil]');
    btn.disabled = true;
    btn.textContent = 'Mengambil laporan\u2026';
    out.innerHTML = '';
    const body = new URLSearchParams({ idperiode: idperiode, idunit: idunit, format: 'html', noback: '1' });
    fetch('/siakad/siakad/rep_rekapkueperdosen', { method: 'POST', body: body, credentials: 'same-origin' })
      .then(function (r) { return r.text(); })
      .then(function (html) {
        const hasil = window.EdomParser.parseRekap(html);
        if (!hasil.rows.length) throw new Error('Laporan periode ini kosong di SIAKAD.');
        if (hasil.periode && hasil.periode.idperiode !== idperiode) {
          throw new Error('Periode laporan (' + hasil.periode.label + ') tidak sesuai pilihan.');
        }
        btn.textContent = 'Mengirim ' + hasil.rows.length + ' dosen\u2026';
        return fetch(API, {
          method: 'POST',
          body: JSON.stringify({ action: 'kirimData', kunci: KUNCI, idperiode: idperiode, rows: hasil.rows })
        }).then(function (r) { return r.json(); });
      })
      .then(function (res) {
        if (!res.ok) throw new Error(res.error || 'Gagal mengirim data.');
        const d = res.data;
        let t = '\u2713 ' + d.periode.replace('Semester ', '') + ': ' + d.jumlah + ' dosen terkirim (' +
          new Date(d.waktu).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }) + ' WIB).\n' +
          Object.keys(d.perFakultas).map(function (f) { return '\u2022 ' + f + ': ' + d.perFakultas[f]; }).join('\n');
        const asing = Object.keys(d.tidakDikenal);
        if (asing.length) {
          t += '\n\nProdi tidak dikenal (tidak masuk laporan):\n' +
            asing.map(function (k) { return '\u2022 ' + k + ' (' + d.tidakDikenal[k] + ')'; }).join('\n');
        }
        out.innerHTML = pesan(t, asing.length ? 'err' : 'ok') +
          '<a href="' + esc(BASE) + '" target="_blank" rel="noopener" style="display:block;margin-top:10px;color:#0b5e3f;font-weight:600">Buka aplikasi EDOM &rarr;</a>';
      })
      .catch(function (e) { out.innerHTML = pesan(e.message, 'err'); })
      .then(function () { btn.disabled = false; btn.textContent = 'Kirim'; });
  }
})();
