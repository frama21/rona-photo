/**
 * The project screens' chrome (ADR-0020): navbar, project banners and status bar around a page module, so pages never
 * import the shell. Two variants reproduce the layouts the pages used to build themselves.
 */
import { useState, type ReactNode } from "react"
import { cn } from "@/shared/helpers/cn.helpers"
import { TopNavbar } from "./navbar/TopNavbar"
import { ProjectBanners } from "./banners/ProjectBanners"
import { StatusBar } from "./status-bar/StatusBar"
import { ActivityPanel } from "./activity/ActivityPanel"
import { ScreenChange } from "./screen/ScreenChange"

/**
 * Wraps the Library or Develop page. Keyed by view in App.tsx, so switching screens remounts it as before.
 * @param props - `view`: which layout; `children`: the page.
 */
export function AppShell({ view, children }: Readonly<{ view: "library" | "develop"; children: ReactNode }>) {
  // A shell mounted inside a View Transition already cross-fades in with it: playing the enter animation too restarts
  // from opacity 0 when the transition ends (a blank frame, then a second fade). Decided once, at mount.
  const [enter] = useState(() => !document.documentElement.hasAttribute("data-vt"))
  if (view === "develop") {
    return (
      // Mobile (UID §8.2): the photo fills the whole screen; the navbar and the tool chrome float over it
      // (transparent navbar, glass bottom stack) instead of squeezing it. Desktop keeps the stacked layout.
      <div className={cn("relative flex min-h-0 flex-1 flex-col", enter && "animate-develop")}>
        <TopNavbar />
        {/* Below the floating mobile navbar; `empty:hidden` so no gap when there is no banner. */}
        <div className="pt-[calc(3.5rem+env(safe-area-inset-top))] empty:hidden md:pt-0">
          <ProjectBanners />
        </div>
        {children}
        {/* Desktop only: mobile shows the page's floating bottom stack instead. */}
        <div className="hidden md:block">
          <StatusBar />
        </div>
        <ActivityPanel />
        <ScreenChange />
      </div>
    )
  }
  return (
    <div className={cn("flex h-full flex-col bg-background text-foreground", enter && "animate-develop")}>
      <TopNavbar />
      <ProjectBanners />
      {children}
      <StatusBar />
      <ActivityPanel />
      <ScreenChange />
    </div>
  )
}
