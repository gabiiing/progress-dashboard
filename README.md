# Progress Dashboard — Proyek Jaringan

Dashboard web statis yang menampilkan progress Plan vs Realisasi AKI per proyek, langsung dari Google Sheets, dengan search/filter, expand detail per proyek, dan chart. Tidak butuh backend — cukup di-host di GitHub Pages atau dibuka lokal.

## 1. Struktur data yang dipakai

Dashboard membaca kolom **berdasarkan posisi**, bukan nama header (lihat [`app.js`](./app.js), objek `COL`). Urutan kolom yang harus ada di sheet kamu:

```
No, BPO UIP, BPO KINERJA, PRK, Nama Proyek, Uraian Pekerjaan,
AI 2026, Kebutuhan AKI 2026,
Plan Jan, Real Jan, Plan Feb, Real Feb, Plan Mar, Real Mar, ... Plan Des, Real Des,
Total Target, Total Realisasi, Progress %, Sisa AKI, (kolom cadangan), Keterangan
```

> Catatan: beberapa sheet sumber punya header yang salah tulis (mis. kolom Feb ke-label "Real Feb" dua kali). Karena parsing berbasis posisi kolom, ini **tidak masalah** — yang penting urutan Plan/Real per bulan Jan→Des tetap konsisten.

Lihat [`data-template.csv`](./data-template.csv) untuk contoh (data dummy, bukan data asli).

Kolom `Keterangan` (kolom terakhir) dipakai untuk menandai proyek dengan isi `UM` — akan tampil sebagai badge kuning dan bisa difilter di dashboard.

## 2. Siapkan Google Sheets

1. Buka sheet kamu, pastikan urutan kolom sesuai di atas.
2. **File > Share > Publish to web** > pilih sheet yang benar > format **CSV** > Publish > copy URL-nya.

> Publish to web membuat data bisa diakses siapa saja yang tahu link CSV-nya. Karena data ini proyek internal, simpan link tersebut **hanya** di `config.js` (lihat langkah 3) — jangan pernah taruh di `app.js`/`index.html`/commit message/dsb, karena file-file itu masuk ke repo publik.

## 3. Hubungkan ke dashboard (aman, tidak masuk git)

```bash
cp config.example.js config.js
```

Edit `config.js` (file ini sudah di-`.gitignore`, tidak akan ter-push ke GitHub):

```js
window.DASHBOARD_CONFIG = {
  SHEET_CSV_URL: "TEMPEL_URL_CSV_KAMU_DI_SINI",
  REFRESH_INTERVAL_SECONDS: 30,
};
```

## 4. Coba lokal

```bash
cd progress-dashboard
python3 -m http.server 8080
# buka http://localhost:8080
```

## 5. Push ke GitHub & aktifkan GitHub Pages (via GitHub Actions)

Karena `config.js` sengaja tidak ikut ter-commit, deploy ke GitHub Pages dilakukan lewat **GitHub Actions** ([`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)) yang men-generate `config.js` on-the-fly dari sebuah repository secret — jadi link CSV asli tidak pernah masuk riwayat git, tapi tetap muncul di situs live-nya.

1. **Tambahkan secret**: di GitHub, buka repo > **Settings > Secrets and variables > Actions > New repository secret**.
   - Name: `SHEET_CSV_URL`
   - Value: URL CSV publish-to-web dari langkah 2.
2. **Aktifkan Pages via Actions**: **Settings > Pages > Source: GitHub Actions** (bukan "Deploy from branch").
3. Push kode (tanpa `config.js`, karena memang gitignored):
   ```bash
   git add .
   git commit -m "Update dashboard"
   git push
   ```
4. Tab **Actions** di repo akan menjalankan workflow `Deploy dashboard to GitHub Pages` otomatis. Setelah selesai (hijau), dashboard live di `https://gabiiing.github.io/progress-dashboard/`.
5. Setiap kali sheet-nya diedit, buka dashboard live-nya lagi — auto-refresh & fetch CSV terbaru berjalan langsung dari browser, tidak perlu re-deploy.

**Penting soal privasi:** meskipun link CSV aman dari riwayat git, situs GitHub Pages tetap publik (siapapun yang tahu URL-nya bisa buka). Karena data ini anggaran/realisasi proyek internal, pertimbangkan juga:
- Set repo GitHub ke **Private** (Actions + Pages tetap jalan; publish site-nya sendiri tetap punya URL publik kecuali pakai GitHub Enterprise), atau
- Cukup jalankan dashboard secara lokal (langkah 4 di atas) tanpa deploy ke internet sama sekali.

## Fitur dashboard

- Cards ringkasan: Total AI 2026, Kebutuhan AKI 2026, Total Realisasi, Progress keseluruhan, jumlah proyek berjalan.
- Chart Plan vs Realisasi per bulan (agregat semua proyek).
- Chart Top 8 proyek dengan Sisa AKI terbesar.
- Search (nama proyek/PRK/uraian pekerjaan), filter status (sudah/belum ada realisasi, ditandai UM), sort (No/Sisa AKI/Progress).
- Klik baris proyek untuk expand detail: PRK, BPO UIP/Kinerja, uraian pekerjaan, breakdown Plan/Real 12 bulan.
- Auto-refresh berkala + tombol refresh manual.

## Struktur file

```
progress-dashboard/
├── index.html          # markup dashboard
├── style.css            # tampilan
├── app.js                # parsing CSV + render tabel/cards/chart/expand
├── config.example.js    # template konfigurasi (aman di-commit)
├── config.js             # konfigurasi asli — GITIGNORED, isi sendiri
├── data-template.csv    # contoh struktur kolom (data dummy)
└── README.md
```
