// Copy file ini jadi "config.js" (config.js sudah di-gitignore, tidak akan
// ter-commit ke GitHub) lalu isi URL CSV publish-to-web dari Google Sheets
// kamu di sini. Ini menjaga agar link sheet asli tidak pernah masuk ke repo.
window.DASHBOARD_CONFIG = {
  SHEET_CSV_URL: "PASTE_PUBLISHED_CSV_URL_HERE",
  REFRESH_INTERVAL_SECONDS: 30,
};
