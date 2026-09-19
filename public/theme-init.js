/**
 * Resolves the stored theme before first paint (DEVELOPMENT_GUIDE §8.1), so a
 * dark-mode user never sees a white flash while the bundle loads.
 *
 * This lives in /public rather than inline in index.html because TDD §13.1
 * requires "No Inline Scripts" and the shipped CSP's `script-src 'self'` has no
 * 'unsafe-inline' — an inline block would simply be blocked. It must stay a
 * plain render-blocking script in <head>: a module or defer would run after the
 * first paint, which is the flash this exists to prevent.
 */
;(function () {
  try {
    // Must read the SAME localStorage key the Zustand persist store writes
    // ('lumen-store' in src/shared/store/index.ts) — kept in lockstep. LUMEN ships
    // dark-first with only light/dark themes: dark unless the user explicitly
    // chose light (legacy 'system'/absent both resolve to dark, matching the
    // store default and normalizeTheme()).
    var stored = localStorage.getItem("lumen-store")
    var ui = stored ? (JSON.parse(stored).state || {}).ui : null
    var theme = ui ? ui.theme : null
    var dark = theme !== "light"
    if (dark) document.documentElement.classList.add("dark")
    // Accent and density are applied here too — ThemeProvider re-applies them
    // on mount, but only after hydration, and the panels would jump.
    if (ui && ui.accentColor) document.documentElement.dataset.accent = ui.accentColor
    if (ui && ui.density) document.documentElement.dataset.density = ui.density
  } catch (e) {
    /* no stored preference — fall through to the light default */
  }
})()
