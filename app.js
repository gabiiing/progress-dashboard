// =====================================================================
// KONFIGURASI dibaca dari config.js (tidak ikut ke git — lihat config.example.js)
// =====================================================================
const DEFAULT_CONFIG = {
  SHEET_CSV_URL: "PASTE_PUBLISHED_CSV_URL_HERE",
  REFRESH_INTERVAL_SECONDS: 30,
};
const CONFIG = Object.assign({}, DEFAULT_CONFIG, window.DASHBOARD_CONFIG || {});

// =====================================================================
// Peta kolom CSV (berbasis POSISI, bukan nama header).
// Sheet sumber punya cacat header: kolom index 10 & 11 sama-sama
// tertulis "Real Feb" padahal posisinya adalah Plan Feb & Real Feb.
// Karena itu parsing dilakukan by-index, bukan by-header-name.
// =====================================================================
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Des"];

const COL = {
  NO: 0,
  BPO_UIP: 1,
  BPO_KINERJA: 2,
  PRK: 3,
  NAMA_PROYEK: 4,
  URAIAN_PEKERJAAN: 5,
  AI_2026: 6,
  KEBUTUHAN_AKI_2026: 7,
  MONTH_START: 8, // Plan Jan; setiap bulan = 2 kolom (Plan, Real)
  TOTAL_TARGET: 32,
  TOTAL_REALISASI: 33,
  PROGRESS_PERSEN: 34,
  SISA_AKI: 35,
  KETERANGAN: 37,
};

let monthlyChart = null;
let topSisaChart = null;
let compareCharts = [];
let allProjects = [];
let selectedIds = new Set();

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

function rowToProject(row, index) {
  const months = MONTHS.map((label, i) => ({
    label,
    plan: parseNumber(row[COL.MONTH_START + i * 2]),
    real: parseNumber(row[COL.MONTH_START + i * 2 + 1]),
  }));

  return {
    idx: index,
    no: row[COL.NO] || "",
    bpoUip: row[COL.BPO_UIP] || "",
    bpoKinerja: row[COL.BPO_KINERJA] || "",
    prk: row[COL.PRK] || "",
    namaProyek: row[COL.NAMA_PROYEK] || "",
    uraianPekerjaan: row[COL.URAIAN_PEKERJAAN] || "",
    ai2026: parseNumber(row[COL.AI_2026]),
    kebutuhanAki2026: parseNumber(row[COL.KEBUTUHAN_AKI_2026]),
    months,
    totalTarget: parseNumber(row[COL.TOTAL_TARGET]),
    totalRealisasi: parseNumber(row[COL.TOTAL_REALISASI]),
    progressPersen: parseNumber(row[COL.PROGRESS_PERSEN]),
    sisaAki: parseNumber(row[COL.SISA_AKI]),
    keterangan: (row[COL.KETERANGAN] || "").trim(),
  };
}

function showStatus(message, isError = true) {
  const el = document.getElementById("statusBanner");
  el.textContent = message;
  el.classList.toggle("hidden", !message);
  el.style.background = isError ? "rgba(241, 101, 101, 0.15)" : "rgba(109, 211, 154, 0.15)";
  el.style.borderColor = isError ? "var(--danger)" : "var(--accent-2)";
}

function setLastUpdated() {
  document.getElementById("lastUpdated").textContent =
    "Terakhir diperbarui: " + new Date().toLocaleTimeString("id-ID");
}

function renderCards(projects) {
  const sum = (key) => projects.reduce((acc, p) => acc + p[key], 0);
  const ai = sum("ai2026");
  const aki = sum("kebutuhanAki2026");
  const realisasi = sum("totalRealisasi");
  const progress = aki > 0 ? (realisasi / aki) * 100 : 0;
  const active = projects.filter((p) => p.totalRealisasi > 0).length;

  document.getElementById("cardAI").textContent = formatIDR(ai);
  document.getElementById("cardAKI").textContent = formatIDR(aki);
  document.getElementById("cardRealisasi").textContent = formatIDR(realisasi);
  document.getElementById("cardProgress").textContent = formatPercent(progress);
  document.getElementById("cardActive").textContent = `${active} / ${projects.length} proyek`;
}

function renderMonthlyChart(projects) {
  const planByMonth = MONTHS.map((_, i) => projects.reduce((acc, p) => acc + p.months[i].plan, 0));
  const realByMonth = MONTHS.map((_, i) => projects.reduce((acc, p) => acc + p.months[i].real, 0));

  const ctx = document.getElementById("chartMonthly").getContext("2d");
  if (monthlyChart) monthlyChart.destroy();
  monthlyChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels: MONTHS,
      datasets: [
        { label: "Plan", data: planByMonth, backgroundColor: "#4f8cff" },
        { label: "Realisasi", data: realByMonth, backgroundColor: "#6dd39a" },
      ],
    },
    options: {
      responsive: true,
      plugins: { legend: { labels: { color: "#e8ecf6" } } },
      scales: {
        x: { ticks: { color: "#9aa6c3" }, grid: { color: "#2a3757" } },
        y: {
          ticks: { color: "#9aa6c3", callback: (v) => (v / 1e9).toFixed(1) + "M" },
          grid: { color: "#2a3757" },
        },
      },
    },
  });
}

function renderTopSisaChart(projects) {
  const top = [...projects]
    .sort((a, b) => b.sisaAki - a.sisaAki)
    .slice(0, 8)
    .reverse();

  const ctx = document.getElementById("chartTopSisa").getContext("2d");
  if (topSisaChart) topSisaChart.destroy();
  topSisaChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels: top.map((p) => (p.namaProyek.length > 28 ? p.namaProyek.slice(0, 28) + "…" : p.namaProyek)),
      datasets: [{ label: "Sisa AKI", data: top.map((p) => p.sisaAki), backgroundColor: "#f4b740" }],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: "#9aa6c3", callback: (v) => (v / 1e9).toFixed(1) + "M" }, grid: { color: "#2a3757" } },
        y: { ticks: { color: "#e8ecf6", font: { size: 10 } }, grid: { display: false } },
      },
    },
  });
}

// =====================================================================
// Grouping: BPO UIP > BPO Kinerja > Nama Proyek (sub-item PRK/Uraian
// Pekerjaan digabung di bawah Nama Proyek yang sama, mis. EPC Section 1/2/3).
// =====================================================================
let expandedGroups = new Set();
let knownTopGroupKeys = new Set();

function groupBy(list, key) {
  const map = new Map();
  list.forEach((item) => {
    const k = item[key] || "";
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(item);
  });
  return map;
}

function aggregateProjects(projects) {
  const sum = (key) => projects.reduce((acc, p) => acc + p[key], 0);
  const ai = sum("ai2026");
  const aki = sum("kebutuhanAki2026");
  const realisasi = sum("totalRealisasi");
  const sisa = sum("sisaAki");
  return { ai, aki, realisasi, sisa, progress: aki > 0 ? (realisasi / aki) * 100 : 0 };
}

function sortProjectsByMode(list, mode) {
  const arr = [...list];
  if (mode === "sisa_desc") return arr.sort((a, b) => b.sisaAki - a.sisaAki);
  if (mode === "progress_desc") return arr.sort((a, b) => b.progressPersen - a.progressPersen);
  if (mode === "progress_asc") return arr.sort((a, b) => a.progressPersen - b.progressPersen);
  return arr.sort((a, b) => Number(a.no) - Number(b.no));
}

function ensureDefaultExpanded(projects) {
  groupBy(projects, "bpoUip").forEach((uipList, uip) => {
    const uipKey = `L1:${uip}`;
    if (!knownTopGroupKeys.has(uipKey)) {
      knownTopGroupKeys.add(uipKey);
      expandedGroups.add(uipKey);
    }
    groupBy(uipList, "bpoKinerja").forEach((_, kinerja) => {
      const kinerjaKey = `L2:${uip}||${kinerja}`;
      if (!knownTopGroupKeys.has(kinerjaKey)) {
        knownTopGroupKeys.add(kinerjaKey);
        expandedGroups.add(kinerjaKey);
      }
    });
  });
}

function buildRenderRows(projects, sortMode, forceExpand) {
  const rows = [];
  const byUip = groupBy(projects, "bpoUip");
  const uipKeys = [...byUip.keys()].sort((a, b) => a.localeCompare(b));

  uipKeys.forEach((uip) => {
    const uipProjects = byUip.get(uip);
    const uipKey = `L1:${uip}`;
    const uipExpanded = forceExpand || expandedGroups.has(uipKey);
    rows.push({ type: "group", level: 1, key: uipKey, label: uip || "(Tanpa BPO UIP)", agg: aggregateProjects(uipProjects), expanded: uipExpanded });
    if (!uipExpanded) return;

    const byKinerja = groupBy(uipProjects, "bpoKinerja");
    const kinerjaKeys = [...byKinerja.keys()].sort((a, b) => a.localeCompare(b));

    kinerjaKeys.forEach((kinerja) => {
      const kinerjaProjects = byKinerja.get(kinerja);
      const kinerjaKey = `L2:${uip}||${kinerja}`;
      const kinerjaExpanded = forceExpand || expandedGroups.has(kinerjaKey);
      rows.push({ type: "group", level: 2, key: kinerjaKey, label: kinerja || "(Tanpa BPO Kinerja)", agg: aggregateProjects(kinerjaProjects), expanded: kinerjaExpanded });
      if (!kinerjaExpanded) return;

      const byProyek = groupBy(kinerjaProjects, "namaProyek");
      let proyekEntries = [...byProyek.entries()].map(([name, list]) => ({ name, list, agg: aggregateProjects(list) }));

      if (sortMode === "sisa_desc") proyekEntries.sort((a, b) => b.agg.sisa - a.agg.sisa);
      else if (sortMode === "progress_desc") proyekEntries.sort((a, b) => b.agg.progress - a.agg.progress);
      else if (sortMode === "progress_asc") proyekEntries.sort((a, b) => a.agg.progress - b.agg.progress);
      else proyekEntries.sort((a, b) => Math.min(...a.list.map((p) => Number(p.no))) - Math.min(...b.list.map((p) => Number(p.no))));

      proyekEntries.forEach(({ name, list, agg }) => {
        if (list.length === 1) {
          rows.push({ type: "project", level: 3, project: list[0] });
          return;
        }
        const proyekKey = `L3:${uip}||${kinerja}||${name}`;
        const proyekExpanded = forceExpand || expandedGroups.has(proyekKey);
        rows.push({ type: "group", level: 3, key: proyekKey, label: name || "(Tanpa Nama Proyek)", agg, count: list.length, expanded: proyekExpanded });
        if (!proyekExpanded) return;
        sortProjectsByMode(list, sortMode).forEach((p) => rows.push({ type: "project", level: 4, project: p }));
      });
    });
  });

  return rows;
}

function buildGroupRow(r) {
  const tr = document.createElement("tr");
  tr.className = `group-row group-level-${r.level}`;
  tr.dataset.groupKey = r.key;
  const indent = (r.level - 1) * 20;
  tr.innerHTML = `
    <td class="expand-toggle">${r.expanded ? "▾" : "▸"}</td>
    <td colspan="2" class="col-left">
      <div class="project-name" style="padding-left:${indent}px">
        <b>${r.label}</b>
        ${r.count ? `<span class="badge-count">${r.count} item</span>` : ""}
      </div>
    </td>
    <td>${formatIDR(r.agg.ai)}</td>
    <td>${formatIDR(r.agg.aki)}</td>
    <td>${formatIDR(r.agg.realisasi)}</td>
    <td>${formatIDR(r.agg.sisa)}</td>
    <td>
      <div class="progress-cell">
        <div class="progress-track"><div class="progress-fill" style="width:${Math.min(r.agg.progress, 100)}%"></div></div>
        <span class="progress-label">${formatPercent(r.agg.progress)}</span>
      </div>
    </td>
  `;
  return tr;
}

function updateSelectionUI() {
  document.getElementById("selectedCount").textContent = selectedIds.size;
  document.getElementById("clearSelectionBtn").disabled = selectedIds.size === 0;
}

function aggregateMonths(projects) {
  return MONTHS.map((label, i) => ({
    label,
    plan: projects.reduce((acc, p) => acc + p.months[i].plan, 0),
    real: projects.reduce((acc, p) => acc + p.months[i].real, 0),
  }));
}

function renderCompareChart() {
  updateSelectionUI();

  const container = document.getElementById("compareCharts");
  const emptyMsg = document.getElementById("compareEmptyMsg");
  const selected = allProjects.filter((p) => selectedIds.has(String(p.idx)));

  compareCharts.forEach((c) => c.destroy());
  compareCharts = [];
  container.innerHTML = "";

  if (!selected.length) {
    container.classList.add("hidden");
    emptyMsg.classList.remove("hidden");
    return;
  }

  container.classList.remove("hidden");
  emptyMsg.classList.add("hidden");

  const groups = groupBy(selected, "namaProyek");

  [...groups.entries()].forEach(([namaProyek, projects], i) => {
    const months = aggregateMonths(projects);

    const box = document.createElement("div");
    box.className = "compare-chart-box";
    box.innerHTML = `<h3>${namaProyek || "(Tanpa Nama Proyek)"}</h3><canvas></canvas>`;
    container.appendChild(box);

    const chart = new Chart(box.querySelector("canvas").getContext("2d"), {
      type: "bar",
      data: {
        labels: MONTHS,
        datasets: [
          { label: "Plan", data: months.map((m) => m.plan), backgroundColor: "#4f8cff" },
          { label: "Realisasi", data: months.map((m) => m.real), backgroundColor: "#6dd39a" },
        ],
      },
      options: {
        responsive: true,
        plugins: { legend: { labels: { color: "#e8ecf6", font: { size: 10 } } } },
        scales: {
          x: { ticks: { color: "#9aa6c3", font: { size: 10 } }, grid: { color: "#2a3757" } },
          y: {
            ticks: { color: "#9aa6c3", callback: (v) => (v / 1e6).toFixed(0) + "jt" },
            grid: { color: "#2a3757" },
          },
        },
      },
    });
    compareCharts.push(chart);
  });
}

function buildDetailRow(p) {
  const tr = document.createElement("tr");
  tr.className = "detail-row";
  tr.dataset.detailFor = p.idx;

  const monthsHtml = p.months
    .map(
      (m) => `
      <div class="detail-month">
        <span class="m-label">${m.label}</span>
        <span class="m-plan">P: ${(m.plan / 1e6).toFixed(0)}jt</span><br>
        <span class="m-real">R: ${(m.real / 1e6).toFixed(0)}jt</span>
      </div>`
    )
    .join("");

  tr.innerHTML = `
    <td colspan="8">
      <div class="detail-panel">
        <div class="detail-meta">
          <div><b>PRK</b>${p.prk || "-"}</div>
          <div><b>BPO UIP / Kinerja</b>${p.bpoUip} / ${p.bpoKinerja}</div>
          <div><b>Uraian Pekerjaan</b>${p.uraianPekerjaan || "-"}</div>
        </div>
        <div class="detail-months">${monthsHtml}</div>
      </div>
    </td>
  `;
  return tr;
}

function buildProjectRow(p, level) {
  const tr = document.createElement("tr");
  tr.className = "project-row";
  tr.dataset.idx = p.idx;
  const indent = (level - 1) * 20;
  const label = level === 4 ? p.uraianPekerjaan || p.namaProyek : p.namaProyek;
  const checked = selectedIds.has(String(p.idx)) ? "checked" : "";
  tr.innerHTML = `
    <td class="expand-toggle">
      <input type="checkbox" class="row-checkbox" data-idx="${p.idx}" ${checked}>
      <span class="arrow-icon">▸</span>
    </td>
    <td>${p.no}</td>
    <td class="col-left">
      <div class="project-name" style="padding-left:${indent}px">
        <span>${label}</span>
        ${p.keterangan === "UM" ? '<span class="badge-um">UM</span>' : ""}
      </div>
    </td>
    <td>${formatIDR(p.ai2026)}</td>
    <td>${formatIDR(p.kebutuhanAki2026)}</td>
    <td>${formatIDR(p.totalRealisasi)}</td>
    <td>${formatIDR(p.sisaAki)}</td>
    <td>
      <div class="progress-cell">
        <div class="progress-track"><div class="progress-fill" style="width:${Math.min(p.progressPersen, 100)}%"></div></div>
        <span class="progress-label">${formatPercent(p.progressPersen)}</span>
      </div>
    </td>
  `;
  return tr;
}

function renderTable(projects) {
  const tbody = document.getElementById("tableBody");
  tbody.innerHTML = "";
  document.getElementById("resultCount").textContent = `${projects.length} proyek ditemukan`;

  if (!projects.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="empty-row">Tidak ada proyek yang cocok dengan pencarian/filter.</td></tr>';
    return;
  }

  const search = document.getElementById("searchInput").value.trim();
  const status = document.getElementById("statusFilter").value;
  const forceExpand = Boolean(search) || status !== "all";
  const sortMode = document.getElementById("sortSelect").value;

  buildRenderRows(projects, sortMode, forceExpand).forEach((r) => {
    tbody.appendChild(r.type === "group" ? buildGroupRow(r) : buildProjectRow(r.project, r.level));
  });
}

function getFilteredProjects() {
  const search = document.getElementById("searchInput").value.trim().toLowerCase();
  const status = document.getElementById("statusFilter").value;

  return allProjects.filter((p) => {
    if (search) {
      const haystack = `${p.namaProyek} ${p.prk} ${p.uraianPekerjaan}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    if (status === "progress" && p.totalRealisasi <= 0) return false;
    if (status === "none" && p.totalRealisasi > 0) return false;
    if (status === "flagged" && p.keterangan !== "UM") return false;
    return true;
  });
}

function applyFilters() {
  renderTable(getFilteredProjects());
}

function loadData() {
  if (!CONFIG.SHEET_CSV_URL || CONFIG.SHEET_CSV_URL === "PASTE_PUBLISHED_CSV_URL_HERE") {
    showStatus(
      "Belum terhubung ke Google Sheets. Copy config.example.js jadi config.js dan isi SHEET_CSV_URL (file ini di-gitignore, tidak akan ke-commit)."
    );
    return;
  }

  const refreshBtn = document.getElementById("refreshBtn");
  refreshBtn.disabled = true;
  refreshBtn.textContent = "Memuat...";

  const bustCacheUrl = CONFIG.SHEET_CSV_URL + (CONFIG.SHEET_CSV_URL.includes("?") ? "&" : "?") + "_=" + Date.now();

  Papa.parse(bustCacheUrl, {
    download: true,
    header: false,
    skipEmptyLines: true,
    complete: (results) => {
      refreshBtn.disabled = false;
      refreshBtn.textContent = "Refresh";

      if (results.errors && results.errors.length) {
        showStatus("Gagal membaca CSV: " + results.errors[0].message);
        return;
      }

      const dataRows = results.data.slice(1).filter((r) => (r[COL.NAMA_PROYEK] || "").trim() !== "");
      if (!dataRows.length) {
        showStatus("Sheet berhasil diakses tapi tidak ada baris data.");
        return;
      }

      allProjects = dataRows.map(rowToProject);
      ensureDefaultExpanded(allProjects);

      showStatus("", false);
      renderCards(allProjects);
      renderMonthlyChart(allProjects);
      renderTopSisaChart(allProjects);
      applyFilters();
      renderCompareChart();
      setLastUpdated();
    },
    error: (err) => {
      refreshBtn.disabled = false;
      refreshBtn.textContent = "Refresh";
      showStatus(
        "Gagal mengambil data dari Google Sheets. Pastikan sheet sudah di-publish ke web sebagai CSV dan URL di config.js benar. (" +
          err.message +
          ")"
      );
    },
  });
}

document.getElementById("refreshBtn").addEventListener("click", loadData);
document.getElementById("searchInput").addEventListener("input", applyFilters);
document.getElementById("statusFilter").addEventListener("change", applyFilters);
document.getElementById("sortSelect").addEventListener("change", applyFilters);

document.getElementById("tableBody").addEventListener("click", (e) => {
  if (e.target.matches(".row-checkbox")) {
    const idx = e.target.dataset.idx;
    if (e.target.checked) selectedIds.add(idx);
    else selectedIds.delete(idx);
    renderCompareChart();
    return;
  }

  const groupRow = e.target.closest("tr.group-row");
  if (groupRow) {
    const key = groupRow.dataset.groupKey;
    if (expandedGroups.has(key)) expandedGroups.delete(key);
    else expandedGroups.add(key);
    applyFilters();
    return;
  }

  const row = e.target.closest("tr.project-row");
  if (!row) return;
  const idx = row.dataset.idx;
  const existingDetail = document.querySelector(`tr.detail-row[data-detail-for="${idx}"]`);

  if (existingDetail) {
    existingDetail.remove();
    row.querySelector(".arrow-icon").textContent = "▸";
    return;
  }

  document.querySelectorAll("tr.detail-row").forEach((el) => el.remove());
  document.querySelectorAll(".arrow-icon").forEach((el) => (el.textContent = "▸"));

  const project = allProjects.find((p) => String(p.idx) === idx);
  if (!project) return;
  row.querySelector(".arrow-icon").textContent = "▾";
  row.after(buildDetailRow(project));
});

document.getElementById("clearSelectionBtn").addEventListener("click", () => {
  selectedIds.clear();
  applyFilters();
  renderCompareChart();
});

document.getElementById("refreshIntervalLabel").textContent = CONFIG.REFRESH_INTERVAL_SECONDS;

loadData();
setInterval(loadData, CONFIG.REFRESH_INTERVAL_SECONDS * 1000);
