/**
 * Applies the light/dark theme as `<html data-theme>`, and mirrors the accent colour preference
 * (UID §14.4) onto the root element, where tokens.css picks it up as a
 * `[data-accent]` override, and the Reduce animations preference as `[data-reduce-motion]`.
 */
import { useEffect, type ReactNode } from "react"
import { useAppStore } from "@/app/stores"

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useAppStore(s => s.ui.theme)
  const accentColor = useAppStore(s => s.ui.accentColor)
  const reduceMotion = useAppStore(s => s.ui.reduceMotion)

  useEffect(() => {
    document.documentElement.dataset.accent = accentColor
  }, [accentColor])

  // CSS (`:root[data-reduce-motion]`) and `prefersReducedMotion()` both read this one attribute.
  useEffect(() => {
    if (reduceMotion) document.documentElement.dataset.reduceMotion = "true"
    else delete document.documentElement.dataset.reduceMotion
  }, [reduceMotion])

  useEffect(() => {
    const dark = theme === "dark"
    document.documentElement.dataset.theme = dark ? "dark" : "light"
    // theme-color can't use var(), so these literals mirror --surface-1 (tokens.css, as the design guide asks): keeping them aligned stops the browser
    // chrome from flashing on hydration. Both media-scoped metas from index.html follow the explicit choice.
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach(meta => meta.setAttribute("content", dark ? "#232323" : "#fafafa"))
  }, [theme])

  return children
}
