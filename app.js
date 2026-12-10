(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const state = { token: null, loginId: null, fakultas: [] };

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

  // ---------------- Periode ----------------
  function isiPeriodeDefault() {
    const now = new Date();
    const tahunIni = now.getFullYear();
    const sel = $('tahun');
    for (let t = tahunIni; t >= tahunIni - 8; t--) {
      sel.append(el('option', { value: t, text: t + '/' + (t + 1) }));
    }
    // Jan–Jul: Gasal tahun lalu sudah selesai; Agu–Des: Genap tahun lalu sudah selesai
    const bulan = now.getMonth() + 1;
    $('semester').value = bulan <= 7 ? 'Gasal' : 'Genap';
    sel.value = tahunIni - 1;
    const hariIni = now.toISOString().slice(0, 10);
    ['tglMulai', 'tglSelesai', 'tglPengesahan'].forEach((id) => { $(id).value = hariIni; });
    infoPeriode();
  }

  function periode() {
    return { semester: $('semester').value, tahun: parseInt($('tahun').value, 10) };
  }

  function labelId(id) {
    const t = parseInt(id.slice(0, 4), 10);
    return (id.slice(4) === '1' ? 'Gasal ' : 'Genap ') + t + '/' + (t + 1);
  }

  function infoPeriode() {
    const p = periode();
    $('periodeInfo').textContent = 'Semester ' + p.semester + ' Tahun Akademik ' + p.tahun + '/' + (p.tahun + 1);
  }

  // ---------------- Login ----------------
  async function muatCaptcha() {
    $('captchaImg').removeAttribute('src');
    $('captcha').value = '';
    try {
      const d = await api('captcha');
      state.loginId = d.loginId;
      $('captchaImg').src = d.captcha;
    } catch (e) {
      pesan('loginMsg', e.message, 'err');
    }
  }

  async function login(ev) {
    ev.preventDefault();
    pesan('loginMsg', '');
    $('btnLogin').disabled = true;
    try {
      const d = await api('login', {
        loginId: state.loginId,
        userid: $('userid').value,
        password: $('password').value,
        captcha: $('captcha').value
      });
      $('password').value = '';
      state.token = d.token;
      store.set('edomToken', d.token);
      await masuk();
    } catch (e) {
      pesan('loginMsg', e.message, 'err');
      muatCaptcha();
    } finally {
      $('btnLogin').disabled = false;
    }
  }

  function keluar(alasan) {
    if (state.token && !alasan) api('logout').catch(() => {});
    state.token = null;
    store.del('edomToken');
    $('viewApp').hidden = true;
    $('userBox').hidden = true;
    $('viewLogin').hidden = false;
    if (alasan) pesan('loginMsg', alasan, 'err');
    muatCaptcha();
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
      $('viewLogin').hidden = true;
      $('viewApp').hidden = false;
      $('userBox').hidden = false;
    } finally {
      sibuk(null);
    }
  }

  // ---------------- Data ----------------
  function tampilkanData(list) {
    const ul = $('listData');
    ul.innerHTML = '';
    if (!list.length) { ul.append(el('li', { class: 'muted', text: 'Belum ada data.' })); return; }
    list.forEach((x) => ul.append(el('li', { text: labelId(x.idperiode) + ' — ' + x.jumlah + ' dosen' })));
  }

  async function ambilData() {
    pesan('ambilMsg', '');
    sibuk('Mengambil data dari SIAKAD…');
    try {
      const d = await api('ambilData', periode());
      let t = d.periode + ': ' + d.jumlah + ' baris dosen tersimpan.\n' +
        Object.entries(d.perFakultas).map(([f, n]) => '• ' + f + ': ' + n).join('\n');
      const asing = Object.entries(d.tidakDikenal);
      if (asing.length) {
        t += '\n\nProdi berikut tidak ada di sheet Prodi sehingga tidak masuk laporan:\n' +
          asing.map(([k, n]) => '• ' + k + ' (' + n + ' dosen)').join('\n');
      }
      pesan('ambilMsg', t, asing.length ? 'err' : 'ok');
      const init = await api('init');
      tampilkanData(init.dataTersimpan);
    } catch (e) {
      pesan('ambilMsg', e.message, 'err');
    } finally {
      sibuk(null);
    }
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
        const d = await api('generate', Object.assign({ fakultas: daftar[i] }, periode(), tgl));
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
    $('semester').addEventListener('change', infoPeriode);
    $('tahun').addEventListener('change', infoPeriode);
    $('formLogin').addEventListener('submit', login);
    $('btnCaptcha').addEventListener('click', muatCaptcha);
    $('btnLogout').addEventListener('click', () => keluar());
    $('btnAmbil').addEventListener('click', ambilData);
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
