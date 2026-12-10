(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const state = { fakultas: [] };

  // ---------------- Panggil API Apps Script ----------------
  async function api(action, data) {
    const body = JSON.stringify(Object.assign({ action }, data || {}));
    let res;
    try {
      // text/plain = "simple request": tidak memicu preflight CORS di Apps Script
      res = await fetch(window.EDOM_API_URL, { method: 'POST', body, redirect: 'follow' });
    } catch (e) {
      throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet.');
    }
    let json;
    try { json = await res.json(); } catch (e) { throw new Error('Respons server tidak valid.'); }
    if (!json.ok) throw new Error(json.error || 'Terjadi kesalahan.');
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
  function isiTanggalDefault() {
    const hariIni = new Date().toISOString().slice(0, 10);
    ['tglMulai', 'tglSelesai', 'tglPengesahan'].forEach((id) => { $(id).value = hariIni; });
  }

  /** ISO -> "10 Des 2026, 10.45 WIB" */
  function waktuWib(iso, detik) {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
        second: detik ? '2-digit' : undefined
      }) + ' WIB';
    } catch (e) { return iso; }
  }

  const ANGKA = (v) => (v === '' || v == null ? '-' : Number(v).toFixed(4));

  // ---------------- Muat awal ----------------
  async function muatAwal() {
    sibuk('Memuat…');
    try {
      const d = await api('init');
      $('linkSheet').href = d.spreadsheetUrl;
      state.fakultas = d.fakultas;
      const sel = $('fakultas');
      sel.innerHTML = '';
      // Urutan & nomor dari server: 1. FEBI, 2. Tarbiyah, 3. FUDA, 4. Fasya, 5. Pascasarjana
      d.fakultas.forEach((f, i) => sel.append(el('option', { value: f, text: (i + 1) + '. ' + f })));
      sel.append(el('option', { value: '__semua__', text: 'Semua fakultas (' + d.fakultas.length + ' laporan)' }));
      tampilkanData(d.dataTersimpan);
    } catch (e) {
      pesan('ambilMsg', e.message, 'err');
    } finally {
      sibuk(null);
    }
  }

  // ---------------- Tarik data ----------------
  const MAKS_SEMESTER = 10;

  function tampilkanData(semua) {
    // Urut periode terbaru dulu (20252 > 20251 > 20242 ...), tampilkan 10 semester terakhir
    const list = (semua || []).slice().sort((a, b) => b.idperiode.localeCompare(a.idperiode)).slice(0, MAKS_SEMESTER);
    state.dataTersimpan = list;
    const ul = $('listData');
    ul.innerHTML = '';
    if (!list.length) ul.append(el('li', { class: 'muted', text: 'Belum ada data. Unggah file dari SIAKAD terlebih dahulu.' }));
    $('infoData').textContent = semua && semua.length > MAKS_SEMESTER
      ? 'Menampilkan ' + MAKS_SEMESTER + ' semester terakhir dari ' + semua.length + ' periode tersimpan.' : '';
    list.forEach((x, i) => {
      const btn = el('button', { type: 'button', text: 'Lihat data' });
      btn.addEventListener('click', () => lihatData(x.idperiode));
      let info = (x.waktuEkspor ? 'Ekspor SIAKAD ' + waktuWib(x.waktuEkspor, true) : 'Waktu ekspor belum tercatat') +
        (x.cakupan ? ' (' + x.cakupan + ')' : '') + ' · diunggah ' + waktuWib(x.waktuUnggah);
      if (x.eksporTertua) {
        info += x.eksporTertua === 'tanpa-waktu'
          ? ' · sebagian data dari unggahan lama'
          : ' · sebagian data dari ekspor ' + waktuWib(x.eksporTertua, true);
      }
      ul.append(el('li', { class: 'item-data' },
        el('span', { class: 'no-urut', text: String(i + 1) }),
        el('div', { class: 'isi-data' }, el('strong', { text: x.label + ' — ' + x.jumlah + ' dosen' }), el('small', { text: info })),
        btn));
    });

    // Pilihan periode di menu Laporan = periode yang datanya sudah ditarik
    const sel = $('periodeLaporan');
    const lama = sel.value;
    sel.innerHTML = '';
    if (!list.length) sel.append(el('option', { value: '', text: 'Belum ada data — unggah file dulu' }));
    list.forEach((x) => sel.append(el('option', { value: x.idperiode, text: x.label })));
    if (lama && list.some((x) => x.idperiode === lama)) sel.value = lama;
    infoPeriodeLaporan();
  }

  function infoPeriodeLaporan() {
    const x = (state.dataTersimpan || []).find((d) => d.idperiode === $('periodeLaporan').value);
    $('periodeLaporanInfo').textContent = x
      ? x.jumlah + ' dosen · ekspor SIAKAD ' + waktuWib(x.waktuEkspor || x.waktuUnggah, true)
      : '';
    $('btnGenerate').disabled = !x;
  }

  // ---------------- Unggah file export SIAKAD ----------------
  function baris(dl, label, nilai) { dl.append(el('dt', { text: label }), el('dd', { text: nilai })); }

  async function pilihFile() {
    pesan('ambilMsg', '');
    state.unggah = null;
    $('btnUnggah').disabled = true;
    $('pratinjau').hidden = true;
    const f = $('fileRekap').files[0];
    if (!f) return;
    try {
      const waktuEkspor = window.EdomParser.bacaNamaFile(f.name);
      if (!waktuEkspor) {
        throw new Error('Nama file harus persis hasil unduhan SIAKAD, mis. "20261210142104 - rekap_kuesioner_per_dosen.xls".\n' +
          'File yang dipilih: "' + f.name + '". Unduh ulang dari SIAKAD dan jangan diganti namanya.');
      }
      const hasil = window.EdomParser.parseRekap(await f.text());
      if (!hasil.rows.length) throw new Error('File ini bukan laporan Rekap Kuesioner Per Dosen, atau isinya kosong.');
      if (!hasil.periode) throw new Error('Periode tidak terbaca dari file. Pastikan file asli dari SIAKAD.');
      if (!hasil.cakupan) throw new Error('Cakupan (Perguruan Tinggi/Fakultas/Program Studi) tidak terbaca dari file.');
      state.unggah = { namaFile: f.name, waktuEkspor, hasil };

      const dl = $('pratinjau');
      dl.innerHTML = '';
      baris(dl, 'Periode', hasil.periode.label);
      baris(dl, hasil.cakupan.jenis, hasil.cakupan.nama);
      baris(dl, 'Ekspor SIAKAD', waktuWib(waktuEkspor.toISOString(), true));
      baris(dl, 'Jumlah dosen', String(hasil.rows.length));
      const ada = (state.dataTersimpan || []).find((x) => x.idperiode === hasil.periode.idperiode);
      const terakhir = ada && ada.waktuEkspor ? new Date(ada.waktuEkspor) : null;
      if (terakhir && waktuEkspor.getTime() === terakhir.getTime()) {
        dl.hidden = false;
        throw new Error('File ini sudah pernah diunggah (ekspor ' + waktuWib(ada.waktuEkspor, true) + ').');
      }
      if (terakhir && waktuEkspor < terakhir) {
        dl.hidden = false;
        throw new Error('File ini lebih lama dari data tersimpan (ekspor ' + waktuWib(ada.waktuEkspor, true) +
          '). Unduh ulang dari SIAKAD bila ingin memperbarui.');
      }
      baris(dl, 'Akan', hasil.cakupan.jenis === 'Perguruan Tinggi'
        ? (ada ? 'mengganti seluruh data ' + hasil.periode.label + ' (' + ada.jumlah + ' dosen)' : 'menyimpan data baru')
        : 'memperbarui data prodi yang ada di file saja');
      dl.hidden = false;
      $('btnUnggah').disabled = false;
    } catch (e) {
      pesan('ambilMsg', e.message, 'err');
    }
  }

  async function unggahData() {
    const u = state.unggah;
    if (!u) return;
    sibuk('Menyimpan ' + u.hasil.rows.length + ' dosen…');
    try {
      const d = await api('kirimData', {
        namaFile: u.namaFile, idperiode: u.hasil.periode.idperiode, cakupan: u.hasil.cakupan, rows: u.hasil.rows
      });
      let t = d.periode + ': ' + d.jumlah + ' dosen tersimpan (ekspor SIAKAD ' + waktuWib(d.waktuEkspor, true) + ').\n' +
        Object.entries(d.perFakultas).map(([f, n]) => '• ' + f + ': ' + n).join('\n');
      const asing = Object.entries(d.tidakDikenal);
      if (asing.length) {
        t += '\n\nProdi berikut tidak ada di sheet Prodi sehingga tidak masuk laporan:\n' +
          asing.map(([k, n]) => '• ' + k + ' (' + n + ' dosen)').join('\n');
      }
      pesan('ambilMsg', t, asing.length ? 'err' : 'ok');
      tampilkanData(d.dataTersimpan);
      $('fileRekap').value = '';
      $('pratinjau').hidden = true;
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
        li.textContent = (d.nomor ? d.nomor + '. ' : '') + d.fakultas + ' — rata-rata ' + d.rataRata + ' (' + d.jumlahProdi + ' prodi)';
        li.append(el('br'), el('a', { href: d.pdfUrl, target: '_blank', rel: 'noopener', text: 'PDF' }),
          el('a', { href: d.docUrl, target: '_blank', rel: 'noopener', text: 'Google Doc' }));
      } catch (e) {
        li.append(el('span', { class: 'err', text: e.message }));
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
  document.addEventListener('DOMContentLoaded', () => {
    isiTanggalDefault();
    $('fileRekap').addEventListener('change', pilihFile);
    $('btnUnggah').addEventListener('click', unggahData);
    $('btnMuatUlang').addEventListener('click', muatUlangData);
    $('periodeLaporan').addEventListener('change', infoPeriodeLaporan);
    $('cariDosen').addEventListener('input', renderTabel);
    $('filterFakultas').addEventListener('change', renderTabel);
    $('btnTutupLihat').addEventListener('click', () => { $('cardLihat').hidden = true; state.lihat = null; });
    $('btnGenerate').addEventListener('click', generate);
    $('formSetting').addEventListener('submit', simpanPengaturan);
    document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => bukaTab(b.dataset.tab)));
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
    muatAwal();
  });
})();
