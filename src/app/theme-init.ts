// Resolves the stored theme before first paint (DEVELOPMENT_GUIDE §8.1), so a dark-mode user never sees a white
// flash while the bundle loads. Served as the classic script `/theme-init.js`, compiled from this file by the
// `classicScript` plugin in vite.config.ts (same output in dev and build). It is a file, not an inline block,
// because TDD §13.1 requires "No Inline Scripts" and the CSP's `script-src 'self'` has no 'unsafe-inline'. It must stay
// a plain render-blocking script in <head>: a module or defer would run after the first paint, which is the flash this
// exists to prevent. No imports: it is not a module.
try {
  // Must read the SAME localStorage key the Zustand persist store writes ('rona-store' in src/app/stores/index.ts),
  // kept in lockstep. RONA ships dark-first with only light/dark themes: dark unless the user explicitly chose light
  // (legacy 'system'/absent both resolve to dark, matching the store default and normalizeTheme()).
  const stored = localStorage.getItem("rona-store")
  const ui: {
    locale?: string
    theme?: string
    accentColor?: string
    density?: string
    reduceMotion?: boolean
  } | null = stored ? (JSON.parse(stored).state || {}).ui : null
  const root = document.documentElement
  // <html lang> before first paint (SRS-I18-004): the stored language, else the browser's first supported one.
  let lang: string | null = ui && (ui.locale === "id" || ui.locale === "en") ? ui.locale : null
  if (!lang) {
    for (const entry of navigator.languages || []) {
      const base = String(entry).toLowerCase().split("-")[0]
      if (base === "id" || base === "en") {
        lang = base
        break
      }
    }
  }
  root.lang = lang || "en"
  const theme = ui ? ui.theme : null
  // Dark unless the user explicitly chose light; the attribute is the suite's theme switch (ADR-0038).
  root.dataset.theme = theme === "light" ? "light" : "dark"
  // The browser chrome follows the chosen theme before first paint (surface-1, mirrors ThemeProvider).
  for (const bar of document.querySelectorAll('meta[name="theme-color"]'))
    bar.setAttribute("content", theme === "light" ? "#fafafa" : "#232323")
  // Accent and density are applied here too: ThemeProvider re-applies them on mount, but only after hydration, and
  // the panels would jump. Ember is the :root default; only the other accents set the attribute. A missing or
  // retired id (e.g. v1.x "amber") keeps ember (SRS-DSN-005, ADR-0035, mirrors normalizeAccent() in the store).
  const accent = ui ? ui.accentColor : null
  if (accent === "teal" || accent === "blue") root.dataset.accent = accent
  if (ui?.density) root.dataset.density = ui.density
  // Reduce motion (Settings ▸ Appearance): set before first paint so nothing animates on the way in.
  if (ui?.reduceMotion === true) root.dataset.reduceMotion = "true"
} catch {
  // no stored preference: fall through to the defaults
}
