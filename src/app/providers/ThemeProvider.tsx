/**
 * Applies the light/dark theme class, and mirrors the other two appearance
 * preferences — accent colour and interface density (UID §14.4) — onto the
 * root element, where tokens.css picks them up as `[data-accent]` /
 * `[data-density]` overrides.
 */
import { useEffect, type ReactNode } from "react"
import { useAppStore } from "@shared/store"

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useAppStore(s => s.ui.theme)
  const accentColor = useAppStore(s => s.ui.accentColor)
  const density = useAppStore(s => s.ui.density)

  useEffect(() => {
    document.documentElement.dataset.accent = accentColor
  }, [accentColor])

  useEffect(() => {
    document.documentElement.dataset.density = density
  }, [density])

  useEffect(() => {
    const dark = theme === "dark"
    document.documentElement.classList.toggle("dark", dark)
    // theme-color can't use var(), so these literals mirror the app background:
    // dark matches index.html's pre-paint meta + the PWA manifest (#0a0a0d),
    // light matches index.html's pre-paint html background (#fafafb). Keeping
    // them aligned stops the browser chrome from flashing on hydration.
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute("content", dark ? "#0a0a0d" : "#fafafb")
  }, [theme])

  return children
}
