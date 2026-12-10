/**
 * Pembaca laporan "Rekap Kuesioner Per Dosen" SIAKAD.
 * Input: HTML laporan (format HTML atau file .xls export SIAKAD yang isinya HTML).
 */
(function (global) {
  'use strict';

  function teks(el) {
    return (el.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function angka(s) {
    // "4,4500" -> 4.45 ; "4.4500" -> 4.45
    return Number(String(s).trim().replace(/\s/g, '').replace(',', '.'));
  }

  /** @return {{rows: Array, periode: {idperiode:string,label:string}|null}} */
  function parseRekap(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const rows = [];
    doc.querySelectorAll('tr').forEach(function (tr) {
      const cells = Array.prototype.map.call(tr.cells, teks);
      if (cells.length !== 24 || !/^\d+[.,]\d+$/.test(cells[23])) return;
      const nilai = cells.slice(3).map(angka);
      if (nilai.some(isNaN)) return;
      rows.push({
        kodeDosen: cells[0],
        namaDosen: cells[1],
        prodi: cells[2],
        nilai: nilai.slice(0, 20),
        rataRata: nilai[20]
      });
    });
    const semua = teks(doc.body || doc.documentElement);
    return { rows: rows, periode: bacaPeriode(semua), cakupan: bacaCakupan(semua) };
  }

  /** "Perguruan Tinggi : UIN KEDIRI" / "Fakultas : ..." / "Program Studi : ..." */
  function bacaCakupan(s) {
    const m = String(s).match(/(Perguruan Tinggi|Fakultas|Program Studi)\s*:\s*(.+?)\s+Periode\s*:/i);
    if (!m) return null;
    const jenis = ['Perguruan Tinggi', 'Fakultas', 'Program Studi'].find(function (j) { return j.toLowerCase() === m[1].toLowerCase(); });
    return { jenis: jenis, nama: m[2].trim() };
  }

  /**
   * Nama file unduhan SIAKAD: "20261210142104 - rekap_kuesioner_per_dosen.xls"
   * (bentuk "_-_" juga diterima, karena sebagian sistem mengganti spasi dengan garis bawah)
   * (akhiran " (1)" dari browser diterima). Return waktu ekspor (WIB) atau null.
   */
  function bacaNamaFile(nama) {
    const m = String(nama).match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?: - |_-_)rekap_kuesioner_per_dosen(?: ?\(\d+\))?\.xls$/i);
    if (!m) return null;
    return new Date(m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':' + m[6] + '+07:00');
  }

  /** Cari "Periode : 2025/2026 Genap" di kepala laporan */
  function bacaPeriode(s) {
    const m = String(s).match(/Periode\s*:?\s*(\d{4})\s*\/\s*(\d{4})\s*(Gasal|Genap)/i);
    if (!m) return null;
    const sem = m[3].charAt(0).toUpperCase() + m[3].slice(1).toLowerCase();
    return { idperiode: m[1] + (sem === 'Gasal' ? '1' : '2'), label: sem + ' ' + m[1] + '/' + m[2] };
  }

  global.EdomParser = { parseRekap: parseRekap, bacaPeriode: bacaPeriode, bacaCakupan: bacaCakupan, bacaNamaFile: bacaNamaFile };
})(typeof window !== 'undefined' ? window : this);
