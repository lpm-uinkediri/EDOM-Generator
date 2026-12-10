(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const state = { token: null, fakultas: [], email: '' };

  // ---------------- Penyimpanan token (aman bila storage diblokir) ----------------
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* abaikan */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* abaikan */ } }
  };

  // ---------------- Panggil API Apps Script ----------------
  async function api(action, data) {
    const body = JSON.stringify(Object.assign({ action, token: state.token }, data || {}));
    let res;
    try {
      // text/plain = "simple request": tidak memicu preflight CORS di Apps Script
      res = await fetch(window.EDOM_API_URL, { method: 'POST', body, redirect: 'follow' });
    } catch (e) {
      throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet.');
    }
    let json;
    try { json = await res.json(); } catch (e) { throw new Error('Respons server tidak valid.'); }
    if (!json.ok) {
      if (json.kode === 'SESI_HABIS' || json.kode === 'BELUM_LOGIN') {
        keluar(json.error);
        throw new Error(json.error);
      }
      throw new Error(json.error || 'Terjadi kesalahan.');
    }
    return json.data;
  }

  function sibuk(teks) {
    $('busyText').textContent = teks || 'Memproses…';
    $('busy').hidden = !teks;
  }

  function pesan(id, teks, jenis) {
    const el = $(id);
    el.textContent = teks || '';
    el.className = 'msg' + (jenis ? ' ' + jenis : '');
  }

  function el(tag, attrs, ...anak) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (k === 'text') e.textContent = v; else e.setAttribute(k, v);
    });
    anak.forEach((a) => e.append(a));
    return e;
  }

  // ---------------- Periode & format ----------------
  function isiPeriodeDefault() {
    const now = new Date();
    const tahunIni = now.getFullYear();
    const sel = $('tahun');
    for (let t = tahunIni; t >= tahunIni - 8; t--) {
      sel.append(el('option', { value: t, text: t + '/' + (t + 1) }));
    }
    // Jan–Jul: Gasal tahun lalu sudah selesai; Agu–Des: Genap tahun lalu sudah selesai
    $('semester').value = now.getMonth() + 1 <= 7 ? 'Gasal' : 'Genap';
    sel.value = tahunIni - 1;
    const hariIni = now.toISOString().slice(0, 10);
    ['tglMulai', 'tglSelesai', 'tglPengesahan'].forEach((id) => { $(id).value = hariIni; });
  }

  function periode() {
    return { semester: $('semester').value, tahun: parseInt($('tahun').value, 10) };
  }

  /** ISO -> "10 Des 2026, 10.45 WIB" */
  function waktuWib(iso) {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
      }) + ' WIB';
    } catch (e) { return iso; }
  }

  const ANGKA = (v) => (v === '' || v == null ? '-' : Number(v).toFixed(4));

  // ---------------- Login (kode via email) ----------------
  function langkahEmail() {
    $('formEmail').hidden = false;
    $('formKode').hidden = true;
    $('kode').value = '';
  }

  async function mintaKode(ev) {
    ev.preventDefault();
    pesan('loginMsg', '');
    $('btnKode').disabled = true;
    try {
      const d = await api('mintaKode', { email: $('email').value.trim() });
      store.set('edomEmail', d.email);
      $('infoKode').textContent = 'Kode dikirim ke ' + d.email + ' (berlaku ' + d.berlakuMenit + ' menit). Periksa juga folder Spam.';
      $('formEmail').hidden = true;
      $('formKode').hidden = false;
      $('kode').focus();
    } catch (e) {
      pesan('loginMsg', e.message, 'err');
    } finally {
      $('btnKode').disabled = false;
    }
  }

  async function login(ev) {
    ev.preventDefault();
    pesan('loginMsg', '');
    $('btnMasuk').disabled = true;
    try {
      const d = await api('masuk', { email: $('email').value.trim(), kode: $('kode').value.trim() });
      state.token = d.token;
      store.set('edomToken', d.token);
      await masuk();
    } catch (e) {
      pesan('loginMsg', e.message, 'err');
    } finally {
      $('btnMasuk').disabled = false;
    }
  }

  function keluar(alasan) {
    if (state.token && !alasan) api('logout').catch(() => {});
    state.token = null;
    store.del('edomToken');
    $('viewApp').hidden = true;
    $('userBox').hidden = true;
    $('viewLogin').hidden = false;
    $('email').value = store.get('edomEmail') || '';
    langkahEmail();
    pesan('loginMsg', alasan || '', alasan ? 'err' : '');
  }

  async function masuk() {
    sibuk('Memuat…');
    try {
      const d = await api('init');
      $('userName').textContent = d.nama;
      $('linkSheet').href = d.spreadsheetUrl;
      state.fakultas = d.fakultas;
      const sel = $('fakultas');
      sel.innerHTML = '';
      d.fakultas.forEach((f) => sel.append(el('option', { value: f, text: f })));
      sel.append(el('option', { value: '__semua__', text: 'Semua fakultas (' + d.fakultas.length + ' laporan)' }));
      tampilkanData(d.dataTersimpan);
      state.email = d.email;
      tampilkanBookmarklet(d.kunci);
      $('viewLogin').hidden = true;
      $('viewApp').hidden = false;
      $('userBox').hidden = false;
    } finally {
      sibuk(null);
    }
  }

  // ---------------- Tarik data ----------------
  function tampilkanData(list) {
    state.dataTersimpan = list;
    const ul = $('listData');
    ul.innerHTML = '';
    if (!list.length) ul.append(el('li', { class: 'muted', text: 'Belum ada data. Tarik data terlebih dahulu.' }));
    list.forEach((x) => {
      const btn = el('button', { type: 'button', text: 'Lihat data' });
      btn.addEventListener('click', () => lihatData(x.idperiode));
      const info = 'Ditarik ' + waktuWib(x.waktu) + (x.oleh ? ' oleh ' + x.oleh : '') +
        (x.sumber ? ' (' + x.sumber + ')' : '') +
        (x.kali > 1 ? ' · ' + x.kali + '× penarikan' : '');
      ul.append(el('li', { class: 'item-data' },
        el('div', {}, el('strong', { text: x.label + ' — ' + x.jumlah + ' dosen' }), el('small', { text: info })),
        btn));
    });

    // Pilihan periode di menu Laporan = periode yang datanya sudah ditarik
    const sel = $('periodeLaporan');
    const lama = sel.value;
    sel.innerHTML = '';
    if (!list.length) sel.append(el('option', { value: '', text: 'Belum ada data — tarik data dulu' }));
    list.forEach((x) => sel.append(el('option', { value: x.idperiode, text: x.label })));
    if (lama && list.some((x) => x.idperiode === lama)) sel.value = lama;
    infoPeriodeLaporan();
  }

  function infoPeriodeLaporan() {
    const x = (state.dataTersimpan || []).find((d) => d.idperiode === $('periodeLaporan').value);
    $('periodeLaporanInfo').textContent = x
      ? x.jumlah + ' dosen · data ditarik ' + waktuWib(x.waktu) + (x.oleh ? ' oleh ' + x.oleh : '')
      : '';
    $('btnGenerate').disabled = !x;
  }

  // ---------------- Bookmarklet ----------------
  function baseApp() { return location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, ''); }

  function kodeBookmarklet(kunci) {
    return "javascript:(function(){window.EDOM_KUNCI='" + kunci + "';window.EDOM_API='" + window.EDOM_API_URL +
      "';var s=document.createElement('script');s.src='" + baseApp() + "kirim.js?v='+Date.now();document.body.appendChild(s);})();";
  }

  /** info = {ada, dibuat} dari server; kunci mentah hanya ada di perangkat yang membuatnya */
  function tampilkanBookmarklet(info) {
    const area = $('bmArea');
    area.innerHTML = '';
    const simpan = store.get('edomKunci:' + state.email);
    const btnBuat = el('button', { type: 'button', class: 'primary block', text: 'Buat bookmarklet' });
    btnBuat.addEventListener('click', buatBookmarklet);

    if (simpan && info && info.ada) {
      const a = el('a', { class: 'bm-link', href: kodeBookmarklet(simpan), title: 'Seret ke bookmarks bar' }, 'Kirim ke EDOM');
      a.addEventListener('click', (e) => { e.preventDefault(); pesan('bmMsg', 'Jangan diklik di sini: seret tombol kuning ke bookmarks bar, lalu klik dari tab SIAKAD.', 'err'); });
      const ol = el('ol', { class: 'langkah' },
        el('li', { text: 'Seret tombol kuning ke bookmarks bar Chrome (Ctrl+Shift+B untuk menampilkannya).' }),
        el('li', { text: 'Buka SIAKAD, login dan pilih role Admin LPM.' }),
        el('li', { text: 'Klik bookmark "Kirim ke EDOM", pilih periode, lalu Kirim.' }),
        el('li', { text: 'Kembali ke sini dan tekan ↻ pada Data tersimpan.' }));
      const ulang = el('button', { type: 'button', class: 'ghost block-link', text: 'Buat ulang (bookmark lama tidak berlaku)' });
      ulang.addEventListener('click', buatBookmarklet);
      area.append(a, ol, el('p', { class: 'kecil-teks', text: 'Bookmark ini berisi kunci pribadi Anda. Jangan dibagikan.' }), ulang,
        el('div', { id: 'bmMsg', class: 'msg' }));
      return;
    }
    if (info && info.ada) {
      area.append(el('p', { class: 'muted small', text: 'Bookmarklet Anda dibuat ' + waktuWib(info.dibuat) +
        '. Jika sudah terpasang di browser, langsung pakai saja. Untuk memasang di perangkat ini, buat ulang (bookmark lama tidak berlaku).' }));
      btnBuat.textContent = 'Buat ulang bookmarklet';
    }
    area.append(btnBuat, el('div', { id: 'bmMsg', class: 'msg' }));
  }

  async function buatBookmarklet() {
    sibuk('Membuat bookmarklet…');
    try {
      const d = await api('buatKunci');
      store.set('edomKunci:' + state.email, d.kunci);
      tampilkanBookmarklet({ ada: true });
    } catch (e) {
      pesan('bmMsg', e.message, 'err');
    } finally {
      sibuk(null);
    }
  }

  // ---------------- Unggah file export SIAKAD ----------------
  async function pilihFile() {
    pesan('ambilMsg', '');
    state.unggah = null;
    $('btnUnggah').disabled = true;
    const f = $('fileRekap').files[0];
    if (!f) return;
    try {
      const html = await f.text();
      const hasil = window.EdomParser.parseRekap(html);
      if (!hasil.rows.length) throw new Error('File ini bukan laporan Rekap Kuesioner Per Dosen, atau isinya kosong.');
      state.unggah = hasil;
      if (hasil.periode) {
        const id = hasil.periode.idperiode;
        $('semester').value = id.slice(4) === '1' ? 'Gasal' : 'Genap';
        $('tahun').value = id.slice(0, 4);
      }
      pesan('ambilMsg', hasil.rows.length + ' dosen terbaca' +
        (hasil.periode ? ' · periode ' + hasil.periode.label + ' (dari file)' : ' · periode tidak tertulis di file, pilih manual') + '.', 'ok');
      $('btnUnggah').disabled = false;
    } catch (e) {
      pesan('ambilMsg', e.message, 'err');
    }
  }

  async function unggahData() {
    if (!state.unggah) return;
    const p = periode();
    const idperiode = String(p.tahun) + (p.semester === 'Gasal' ? '1' : '2');
    if (state.unggah.periode && state.unggah.periode.idperiode !== idperiode) {
      pesan('ambilMsg', 'Periode pilihan tidak sama dengan periode di file (' + state.unggah.periode.label + ').', 'err');
      return;
    }
    sibuk('Mengirim ' + state.unggah.rows.length + ' dosen…');
    try {
      const d = await api('kirimData', { idperiode, rows: state.unggah.rows });
      let t = d.periode + ': ' + d.jumlah + ' dosen tersimpan (' + waktuWib(d.waktu) + ').\n' +
        Object.entries(d.perFakultas).map(([f, n]) => '• ' + f + ': ' + n).join('\n');
      const asing = Object.entries(d.tidakDikenal);
      if (asing.length) {
        t += '\n\nProdi berikut tidak ada di sheet Prodi sehingga tidak masuk laporan:\n' +
          asing.map(([k, n]) => '• ' + k + ' (' + n + ' dosen)').join('\n');
      }
      pesan('ambilMsg', t, asing.length ? 'err' : 'ok');
      tampilkanData(d.dataTersimpan);
      $('fileRekap').value = '';
      state.unggah = null;
      $('btnUnggah').disabled = true;
    } catch (e) {
      pesan('ambilMsg', e.message, 'err');
    } finally {
      sibuk(null);
    }
  }

  async function muatUlangData() {
    sibuk('Memuat…');
    try { tampilkanData((await api('init')).dataTersimpan); }
    catch (e) { pesan('ambilMsg', e.message, 'err'); }
    finally { sibuk(null); }
  }

  // ---------------- Lihat data per periode ----------------
  async function lihatData(idperiode) {
    sibuk('Memuat data…');
    try {
      const d = await api('lihatData', { idperiode });
      state.lihat = d;
      $('lihatJudul').textContent = 'Data ' + d.periode.replace('Semester ', '');
      const fak = [...new Set(d.baris.map((r) => r[3]))].sort();
      const sel = $('filterFakultas');
      sel.innerHTML = '';
      sel.append(el('option', { value: '', text: 'Semua fakultas' }));
      fak.forEach((f) => sel.append(el('option', { value: f, text: f })));
      $('cariDosen').value = '';
      $('cardLihat').hidden = false;
      renderTabel();
      $('cardLihat').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      pesan('ambilMsg', e.message, 'err');
    } finally {
      sibuk(null);
    }
  }

  function renderTabel() {
    const d = state.lihat;
    if (!d) return;
    const q = $('cariDosen').value.trim().toLowerCase();
    const f = $('filterFakultas').value;
    const rows = d.baris.filter((r) =>
      (!f || r[3] === f) && (!q || String(r[0]).toLowerCase().includes(q) || String(r[1]).toLowerCase().includes(q)));

    const t = $('tabelData');
    t.innerHTML = '';
    const head = el('tr', {});
    d.kolom.forEach((k, i) => head.append(el('th', { class: i >= 4 ? 'num' : '', text: k })));
    t.append(el('thead', {}, head));
    const tb = document.createElement('tbody');
    const frag = document.createDocumentFragment();
    rows.forEach((r) => {
      const tr = document.createElement('tr');
      r.forEach((v, i) => tr.append(el('td', { class: i === 1 ? 'nama' : i >= 4 ? 'num' : '', text: i >= 4 ? ANGKA(v) : v })));
      frag.append(tr);
    });
    tb.append(frag);
    t.append(tb);
    $('lihatInfo').textContent = 'Menampilkan ' + rows.length + ' dari ' + d.baris.length + ' dosen.';
  }

  // ---------------- Laporan ----------------
  async function generate() {
    pesan('genMsg', '');
    const tgl = { tglMulai: $('tglMulai').value, tglSelesai: $('tglSelesai').value, tglPengesahan: $('tglPengesahan').value };
    if (!tgl.tglMulai || !tgl.tglSelesai || !tgl.tglPengesahan) { pesan('genMsg', 'Lengkapi semua tanggal.', 'err'); return; }
    if (tgl.tglMulai > tgl.tglSelesai) { pesan('genMsg', 'Tanggal mulai melewati tanggal selesai.', 'err'); return; }

    const pilih = $('fakultas').value;
    const daftar = pilih === '__semua__' ? state.fakultas : [pilih];
    const ul = $('listHasil');
    ul.innerHTML = '';
    $('btnGenerate').disabled = true;
    // Satu permintaan per fakultas agar tidak melewati batas waktu Apps Script (6 menit)
    for (let i = 0; i < daftar.length; i++) {
      sibuk('Membuat laporan ' + (i + 1) + '/' + daftar.length + ':\nFakultas ' + daftar[i] + '…');
      const li = el('li', { text: daftar[i] + ': ' });
      ul.append(li);
      try {
        const d = await api('generate', Object.assign({ fakultas: daftar[i], idperiode: $('periodeLaporan').value }, tgl));
        li.textContent = d.fakultas + ' — rata-rata ' + d.rataRata + ' (' + d.jumlahProdi + ' prodi)';
        li.append(el('br'), el('a', { href: d.pdfUrl, target: '_blank', rel: 'noopener', text: 'PDF' }),
          el('a', { href: d.docUrl, target: '_blank', rel: 'noopener', text: 'Google Doc' }));
      } catch (e) {
        li.append(el('span', { class: 'err', text: e.message }));
        if (!state.token) break;
      }
    }
    sibuk(null);
    $('btnGenerate').disabled = false;
    infoPeriodeLaporan();
  }

  // ---------------- Pengaturan ----------------
  const LABEL_SETTING = {
    TARGET_NILAI: 'Target nilai institusi',
    KOTA_PENGESAHAN: 'Kota pengesahan',
    JABATAN_PENANDATANGAN: 'Jabatan penandatangan',
    NAMA_PENANDATANGAN: 'Nama penandatangan',
    FONT_DOKUMEN: 'Font dokumen',
    LOGO_FILE_ID: 'Logo UIN (link/ID Drive)',
    STEMPEL_FILE_ID: 'Cap LPM (link/ID Drive)',
    TTD_FILE_ID: 'Tanda tangan (link/ID Drive)',
    OUTPUT_FOLDER_ID: 'Folder hasil laporan (link/ID Drive)'
  };

  function tampilkanPengaturan(s) {
    const umum = $('settingUmum');
    umum.innerHTML = '';
    s.umum.filter((x) => LABEL_SETTING[x.kunci]).forEach((x) => {
      const input = el('input', { name: x.kunci, value: x.nilai == null ? '' : x.nilai });
      if (x.kunci === 'TARGET_NILAI') { input.setAttribute('inputmode', 'decimal'); }
      umum.append(el('label', { text: LABEL_SETTING[x.kunci] }, input));
    });
    const w = $('settingWarna');
    w.innerHTML = '';
    w.append(el('div', { class: 'warna-row warna-head' },
      el('span', { text: 'Fakultas' }), el('span', { text: 'Fakultas' }), el('span', { text: 'Prodi' })));
    s.warna.forEach((x) => {
      w.append(el('div', { class: 'warna-row', 'data-fakultas': x.fakultas },
        el('span', { text: x.fakultas }),
        el('input', { type: 'color', value: x.fakultasWarna, 'data-jenis': 'fakultasWarna', 'aria-label': 'Warna grafik fakultas ' + x.fakultas }),
        el('input', { type: 'color', value: x.prodiWarna, 'data-jenis': 'prodiWarna', 'aria-label': 'Warna grafik prodi ' + x.fakultas })));
    });
  }

  async function muatPengaturan() {
    pesan('settingMsg', 'Memuat…');
    try {
      tampilkanPengaturan(await api('pengaturan'));
      pesan('settingMsg', '');
    } catch (e) { pesan('settingMsg', e.message, 'err'); }
  }

  async function simpanPengaturan(ev) {
    ev.preventDefault();
    const umum = {};
    $('settingUmum').querySelectorAll('input').forEach((i) => { umum[i.name] = i.value; });
    const warna = [...$('settingWarna').querySelectorAll('.warna-row[data-fakultas]')].map((r) => ({
      fakultas: r.dataset.fakultas,
      fakultasWarna: r.querySelector('[data-jenis=fakultasWarna]').value,
      prodiWarna: r.querySelector('[data-jenis=prodiWarna]').value
    }));
    sibuk('Menyimpan pengaturan…');
    try {
      tampilkanPengaturan(await api('simpanPengaturan', { data: { umum, warna } }));
      pesan('settingMsg', 'Pengaturan tersimpan.', 'ok');
    } catch (e) {
      pesan('settingMsg', e.message, 'err');
    } finally { sibuk(null); }
  }

  // ---------------- Tab ----------------
  function bukaTab(id) {
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === id));
    document.querySelectorAll('.tabpane').forEach((p) => { p.hidden = p.id !== id; });
    if (id === 'tabPengaturan') muatPengaturan();
  }

  // ---------------- Mulai ----------------
  document.addEventListener('DOMContentLoaded', async () => {
    isiPeriodeDefault();
    $('periodeLaporan').addEventListener('change', infoPeriodeLaporan);
    $('cariDosen').addEventListener('input', renderTabel);
    $('filterFakultas').addEventListener('change', renderTabel);
    $('btnTutupLihat').addEventListener('click', () => { $('cardLihat').hidden = true; state.lihat = null; });
    $('formEmail').addEventListener('submit', mintaKode);
    $('formKode').addEventListener('submit', login);
    $('btnGantiEmail').addEventListener('click', langkahEmail);
    $('fileRekap').addEventListener('change', pilihFile);
    $('btnUnggah').addEventListener('click', unggahData);
    $('btnMuatUlang').addEventListener('click', muatUlangData);
    $('btnLogout').addEventListener('click', () => keluar());
    $('btnGenerate').addEventListener('click', generate);
    $('formSetting').addEventListener('submit', simpanPengaturan);
    document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => bukaTab(b.dataset.tab)));

    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

    state.token = store.get('edomToken');
    if (state.token) {
      try { await masuk(); return; } catch (e) {
        if (!$('viewLogin').hidden) return; // api() sudah mengarahkan ke login
      }
    }
    keluar();
  });
})();
