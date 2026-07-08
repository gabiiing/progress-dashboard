# Progress Dashboard

Dashboard web statis yang menampilkan progress Target vs Realisasi (SKAI/AKI) langsung dari Google Sheets, auto-refresh secara berkala. Tidak butuh backend — cukup di-host di GitHub Pages.

## 1. Siapkan Google Sheets

1. Buka [Google Sheets](https://sheets.google.com), buat spreadsheet baru.
2. Import [`data-template.csv`](./data-template.csv): **File > Import > Upload**, pilih file itu, mode **Replace current sheet**.
3. Edit datanya sesuai kebutuhan. Kolom yang dipakai dashboard:
   - `No`, `Pekerjaan`, `SKAI_AKI`, `WF_Persen`
   - `Bulan1_Target`, `Bulan1_Realisasi`, `Bulan2_Target`, `Bulan2_Realisasi`, `Bulan3_Target`, `Bulan3_Realisasi`
   - `Realisasi_Akumulatif`, `Sisa_AKI`, `Progress_Persen`
   - Baris terakhir dengan `Pekerjaan = Total` otomatis dirender sebagai baris total di tabel & cards.
   - Angka ditulis polos tanpa titik/koma ribuan (mis. `48344826045`), persen ditulis sebagai angka biasa (mis. `13.08` untuk 13,08%).

## 2. Publish sheet sebagai CSV

1. Di Google Sheets: **File > Share > Publish to web**.
2. Pilih sheet yang benar, format **Comma-separated values (.csv)**.
3. Klik **Publish**, copy URL yang muncul (bentuknya `https://docs.google.com/spreadsheets/d/e/xxxx/pub?output=csv`).
4. Setiap kali sheet ini diedit, URL ini otomatis reflect data terbaru — inilah yang membuat dashboard "real-time".

> Catatan: publish to web membuat data ini bisa diakses siapa saja yang punya link CSV-nya. Jangan pakai untuk data sensitif.

## 3. Hubungkan ke dashboard

Buka [`app.js`](./app.js), edit bagian atas:

```js
const CONFIG = {
  SHEET_CSV_URL: "TEMPEL_URL_CSV_KAMU_DI_SINI",
  REFRESH_INTERVAL_SECONDS: 30,
  MONTH_LABELS: ["Oct-26", "Nov-26", "Dec-26"], // sesuaikan nama bulan
};
```

## 4. Coba lokal

Buka `index.html` langsung di browser, atau jalankan server statis sederhana:

```bash
cd progress-dashboard
python3 -m http.server 8080
# buka http://localhost:8080
```

## 5. Push ke GitHub & aktifkan GitHub Pages

```bash
git init
git add .
git commit -m "Initial progress dashboard"
git branch -M main
git remote add origin https://github.com/gabiiing/progress-dashboard.git
git push -u origin main
```

Lalu di GitHub: **Settings > Pages > Source: Deploy from branch > branch `main` / folder `/(root)`**. Dashboard akan live di `https://gabiiing.github.io/progress-dashboard/`.

## Struktur file

```
progress-dashboard/
├── index.html         # markup dashboard
├── style.css           # tampilan
├── app.js               # konfigurasi + fetch CSV + render tabel/cards/chart
├── data-template.csv   # template untuk diimpor ke Google Sheets
└── README.md
```
