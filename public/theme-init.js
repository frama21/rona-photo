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
    // ('rona-store' in src/app/stores/index.ts) — kept in lockstep. RONA ships
    // dark-first with only light/dark themes: dark unless the user explicitly
    // chose light (legacy 'system'/absent both resolve to dark, matching the
    // store default and normalizeTheme()).
    var stored = localStorage.getItem("rona-store")
    var ui = stored ? (JSON.parse(stored).state || {}).ui : null
    // <html lang> before first paint (SRS-I18-004): the stored language, else the browser's first supported one.
    var lang = ui && (ui.locale === "id" || ui.locale === "en") ? ui.locale : null
    if (!lang) {
      var langs = navigator.languages || []
      for (var i = 0; i < langs.length && !lang; i++) {
        var base = String(langs[i]).toLowerCase().split("-")[0]
        if (base === "id" || base === "en") lang = base
      }
    }
    document.documentElement.lang = lang || "en"
    var theme = ui ? ui.theme : null
    // Dark unless the user explicitly chose light; the attribute is the suite's theme switch (ADR-0038).
    document.documentElement.dataset.theme = theme === "light" ? "light" : "dark"
    // The browser chrome follows the chosen theme before first paint (surface-1, mirrors ThemeProvider).
    var bar = document.querySelectorAll('meta[name="theme-color"]')
    for (var m = 0; m < bar.length; m++) bar[m].setAttribute("content", theme === "light" ? "#fafafa" : "#232323")
    // Accent and density are applied here too — ThemeProvider re-applies them
    // on mount, but only after hydration, and the panels would jump.
    // Ember is the :root default; only the other accents set the attribute. A missing or retired id (e.g. v1.x
    // "amber") keeps ember (SRS-DSN-005, ADR-0035 — mirrors normalizeAccent() in the store).
    var accent = ui ? ui.accentColor : null
    if (accent === "teal" || accent === "blue") document.documentElement.dataset.accent = accent
    if (ui && ui.density) document.documentElement.dataset.density = ui.density
    // Reduce motion (Settings ▸ Appearance): set before first paint so nothing animates on the way in.
    if (ui && ui.reduceMotion === true) document.documentElement.dataset.reduceMotion = "true"
  } catch (e) {
    /* no stored preference — fall through to the defaults */
  }
})()
