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
    // theme-color can't use var(), so these literals mirror --bg (tokens.css): keeping them aligned stops the browser
    // chrome from flashing on hydration. Both media-scoped metas from index.html follow the explicit choice.
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach(meta => meta.setAttribute("content", dark ? "#1c1c1c" : "#f3f3f3"))
  }, [theme])

  return children
}
