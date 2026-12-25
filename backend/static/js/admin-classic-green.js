/* Retire saved dark-mode preferences from the previous admin design. */
document.documentElement.setAttribute("data-bs-theme", "light");
try {
  localStorage.setItem("jazzmin-theme-mode", "light");
  localStorage.removeItem("jazzmin-theme");
} catch (_) {
  // The stylesheet also supplies light colors when storage is unavailable.
}
