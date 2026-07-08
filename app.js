// =====================================================================
// KONFIGURASI — edit bagian ini sesuai Google Sheets kamu.
// =====================================================================
const CONFIG = {
  // Ambil dari: Google Sheets > File > Share > Publish to web > pilih
  // sheet yang benar > format "Comma-separated values (.csv)" > Publish.
  // Contoh: "https://docs.google.com/spreadsheets/d/e/2PACX-xxxx/pub?output=csv"
  SHEET_CSV_URL: "PASTE_PUBLISHED_CSV_URL_HERE",

  // Seberapa sering dashboard narik ulang data (detik).
  REFRESH_INTERVAL_SECONDS: 30,

  // Label 3 kolom bulan di tabel & chart. Ganti sesuai isi sheet kamu.
  MONTH_LABELS: ["Bulan 1", "Bulan 2", "Bulan 3"],
};

// =====================================================================
// Kolom CSV yang diharapkan (lihat data-template.csv):
// No, Pekerjaan, SKAI_AKI, WF_Persen,
// Bulan1_Target, Bulan1_Realisasi, Bulan2_Target, Bulan2_Realisasi,
// Bulan3_Target, Bulan3_Realisasi, Realisasi_Akumulatif, Sisa_AKI, Progress_Persen
// Baris dengan Pekerjaan = "Total" akan dirender sebagai baris total.
// =====================================================================

let monthlyChart = null;
let progressChart = null;
let refreshTimer = null;

function parseNumber(raw) {
  if (raw === undefined || raw === null) return 0;
  let s = String(raw).trim();
  if (s === "" || s === "-") return 0;
  s = s.replace(/[^0-9.,-]/g, "");
  if (s === "") return 0;

  const hasComma = s.includes(",");
  const hasDot = s.includes(".");

  if (hasComma && hasDot) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      s = s.replace(/,/g, "");
    }
  } else if (hasComma && !hasDot) {
    const parts = s.split(",");
    s = parts.length === 2 && parts[1].length <= 2 ? parts.join(".") : s.replace(/,/g, "");
  } else if (hasDot && !hasComma) {
    const parts = s.split(".");
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      s = s.replace(/\./g, "");
    }
  }

  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

function formatIDR(n) {
  return "Rp " + Math.round(n).toLocaleString("id-ID");
}

function formatPercent(n) {
  return n.toFixed(2).replace(".", ",") + "%";
}

function isTotalRow(row) {
  const pekerjaan = (row.Pekerjaan || "").trim().toLowerCase();
  const no = (row.No || "").trim().toLowerCase();
  return pekerjaan === "total" || no === "total";
}

function showStatus(message, isError = true) {
  const el = document.getElementById("statusBanner");
  el.textContent = message;
  el.classList.toggle("hidden", !message);
  el.style.background = isError ? "rgba(241, 101, 101, 0.15)" : "rgba(109, 211, 154, 0.15)";
  el.style.borderColor = isError ? "var(--danger)" : "var(--accent-2)";
}

function setLastUpdated() {
  const now = new Date();
  document.getElementById("lastUpdated").textContent =
    "Terakhir diperbarui: " + now.toLocaleTimeString("id-ID");
}

function renderTable(rows) {
  const tbody = document.getElementById("tableBody");
  tbody.innerHTML = "";

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="12" class="empty-row">Tidak ada data pada sheet.</td></tr>';
    return;
  }

  rows.forEach((row) => {
    const total = isTotalRow(row);
    const progress = parseNumber(row.Progress_Persen);
    const tr = document.createElement("tr");
    if (total) tr.classList.add("total-row");

    tr.innerHTML = `
      <td>${row.No ?? ""}</td>
      <td class="pekerjaan-cell">${row.Pekerjaan ?? ""}</td>
      <td>${formatIDR(parseNumber(row.SKAI_AKI))}</td>
      <td>${formatPercent(parseNumber(row.WF_Persen))}</td>
      <td>${formatIDR(parseNumber(row.Bulan1_Target))}</td>
      <td>${formatIDR(parseNumber(row.Bulan1_Realisasi))}</td>
      <td>${formatIDR(parseNumber(row.Bulan2_Target))}</td>
      <td>${formatIDR(parseNumber(row.Bulan2_Realisasi))}</td>
      <td>${formatIDR(parseNumber(row.Bulan3_Target))}</td>
      <td>${formatIDR(parseNumber(row.Bulan3_Realisasi))}</td>
      <td>${formatIDR(parseNumber(row.Realisasi_Akumulatif))}</td>
      <td>${formatIDR(parseNumber(row.Sisa_AKI))}</td>
      <td>
        <div class="progress-cell">
          <div class="progress-track"><div class="progress-fill" style="width:${Math.min(progress, 100)}%"></div></div>
          <span class="progress-label">${formatPercent(progress)}</span>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById("thOct").textContent = CONFIG.MONTH_LABELS[0] || "Bulan 1";
  document.getElementById("thNov").textContent = CONFIG.MONTH_LABELS[1] || "Bulan 2";
  document.getElementById("thDec").textContent = CONFIG.MONTH_LABELS[2] || "Bulan 3";
}

function renderCards(rows) {
  const totalRow = rows.find(isTotalRow);
  const dataRows = rows.filter((r) => !isTotalRow(r));

  const sum = (rows, key) => rows.reduce((acc, r) => acc + parseNumber(r[key]), 0);

  const skai = totalRow ? parseNumber(totalRow.SKAI_AKI) : sum(dataRows, "SKAI_AKI");
  const realisasi = totalRow ? parseNumber(totalRow.Realisasi_Akumulatif) : sum(dataRows, "Realisasi_Akumulatif");
  const sisa = totalRow ? parseNumber(totalRow.Sisa_AKI) : sum(dataRows, "Sisa_AKI");
  const progress = totalRow ? parseNumber(totalRow.Progress_Persen) : (skai > 0 ? (realisasi / skai) * 100 : 0);

  document.getElementById("cardSkai").textContent = formatIDR(skai);
  document.getElementById("cardRealisasi").textContent = formatIDR(realisasi);
  document.getElementById("cardSisa").textContent = formatIDR(sisa);
  document.getElementById("cardProgress").textContent = formatPercent(progress);
}

function renderCharts(rows) {
  const dataRows = rows.filter((r) => !isTotalRow(r));

  const monthlyTarget = [1, 2, 3].map((i) => dataRows.reduce((acc, r) => acc + parseNumber(r[`Bulan${i}_Target`]), 0));
  const monthlyRealisasi = [1, 2, 3].map((i) => dataRows.reduce((acc, r) => acc + parseNumber(r[`Bulan${i}_Realisasi`]), 0));

  const monthlyCtx = document.getElementById("chartMonthly").getContext("2d");
  if (monthlyChart) monthlyChart.destroy();
  monthlyChart = new Chart(monthlyCtx, {
    type: "bar",
    data: {
      labels: CONFIG.MONTH_LABELS,
      datasets: [
        { label: "Target", data: monthlyTarget, backgroundColor: "#4f8cff" },
        { label: "Realisasi", data: monthlyRealisasi, backgroundColor: "#6dd39a" },
      ],
    },
    options: {
      responsive: true,
      plugins: { legend: { labels: { color: "#e8ecf6" } } },
      scales: {
        x: { ticks: { color: "#9aa6c3" }, grid: { color: "#2a3757" } },
        y: { ticks: { color: "#9aa6c3", callback: (v) => (v / 1e9).toFixed(0) + "M" }, grid: { color: "#2a3757" } },
      },
    },
  });

  const progressCtx = document.getElementById("chartProgress").getContext("2d");
  if (progressChart) progressChart.destroy();
  progressChart = new Chart(progressCtx, {
    type: "bar",
    data: {
      labels: dataRows.map((r) => r.Pekerjaan),
      datasets: [
        {
          label: "Progress (%)",
          data: dataRows.map((r) => parseNumber(r.Progress_Persen)),
          backgroundColor: "#f4b740",
        },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { min: 0, max: 100, ticks: { color: "#9aa6c3" }, grid: { color: "#2a3757" } },
        y: { ticks: { color: "#e8ecf6" }, grid: { display: false } },
      },
    },
  });
}

function loadData() {
  if (!CONFIG.SHEET_CSV_URL || CONFIG.SHEET_CSV_URL === "PASTE_PUBLISHED_CSV_URL_HERE") {
    showStatus(
      "Belum terhubung ke Google Sheets. Publish sheet kamu ke web sebagai CSV, lalu isi CONFIG.SHEET_CSV_URL di app.js."
    );
    return;
  }

  const refreshBtn = document.getElementById("refreshBtn");
  refreshBtn.disabled = true;
  refreshBtn.textContent = "Memuat...";

  const bustCacheUrl = CONFIG.SHEET_CSV_URL + (CONFIG.SHEET_CSV_URL.includes("?") ? "&" : "?") + "_=" + Date.now();

  Papa.parse(bustCacheUrl, {
    download: true,
    header: true,
    skipEmptyLines: true,
    complete: (results) => {
      refreshBtn.disabled = false;
      refreshBtn.textContent = "Refresh";

      if (results.errors && results.errors.length) {
        showStatus("Gagal membaca CSV: " + results.errors[0].message);
        return;
      }

      const rows = results.data.filter((r) => (r.Pekerjaan || "").trim() !== "");
      if (!rows.length) {
        showStatus("Sheet berhasil diakses tapi tidak ada baris data.");
        return;
      }

      showStatus("", false);
      renderCards(rows);
      renderTable(rows);
      renderCharts(rows);
      setLastUpdated();
    },
    error: (err) => {
      refreshBtn.disabled = false;
      refreshBtn.textContent = "Refresh";
      showStatus(
        "Gagal mengambil data dari Google Sheets. Pastikan sheet sudah di-publish ke web sebagai CSV dan URL di app.js benar. (" +
          err.message +
          ")"
      );
    },
  });
}

document.getElementById("refreshBtn").addEventListener("click", loadData);
document.getElementById("refreshIntervalLabel").textContent = CONFIG.REFRESH_INTERVAL_SECONDS;

loadData();
refreshTimer = setInterval(loadData, CONFIG.REFRESH_INTERVAL_SECONDS * 1000);
