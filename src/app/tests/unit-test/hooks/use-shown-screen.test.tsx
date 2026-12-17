/** The screen follows the app at once without View Transitions or before the chunks are loaded, and swaps inside one otherwise. */
import { describe, it, expect, vi, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { act, cleanup, render, screen } from "@testing-library/react"
import { useShownScreen } from "../../../router/hooks/useShownScreen"
import type { AppView } from "@/app/stores"

const preload = { loaded: false, preloadRoutes: vi.fn(() => Promise.resolve()) }
await mockModule("@/app/router/services/route-preload.service", () => ({
  preloadRoutes: preload.preloadRoutes,
  routesLoaded: () => preload.loaded
}))

type Doc = { startViewTransition?: unknown }
const doc = document as unknown as Doc

afterEach(() => {
  cleanup()
  delete doc.startViewTransition
  unstubAllGlobals()
})

/**
 * Shows the screen name the hook returns.
 * @param props - The screen the app is on.
 * @returns The element.
 */
function Probe({ screen: s }: { screen: AppView }) {
  return <p data-testid="shown">{useShownScreen(s)}</p>
}

describe("useShownScreen", () => {
  it("without View Transitions the screen is the app's screen straight away", () => {
    stubGlobal("matchMedia", () => ({ matches: false }))
    preload.loaded = true
    const { rerender } = render(<Probe screen="welcome" />)
    rerender(<Probe screen="library" />)
    expect(screen.getByTestId("shown")).toHaveTextContent("library")
  })

  it("before the screens' code is loaded it swaps at once (no transition that would suspend) and starts loading it", () => {
    stubGlobal("matchMedia", () => ({ matches: false }))
    preload.loaded = false
    preload.preloadRoutes.mockClear()
    const start = vi.fn()
    doc.startViewTransition = start
    const { rerender } = render(<Probe screen="welcome" />)
    rerender(<Probe screen="library" />)
    expect(screen.getByTestId("shown")).toHaveTextContent("library")
    expect(start).not.toHaveBeenCalled()
    expect(preload.preloadRoutes).toHaveBeenCalled()
  })

  it("with them it keeps the old screen until the transition runs its update, then swaps", async () => {
    stubGlobal("matchMedia", () => ({ matches: false }))
    preload.loaded = true
    const updates: Array<() => void> = []
    const dirs: Array<string | undefined> = []
    doc.startViewTransition = vi.fn((update: () => void) => {
      updates.push(update)
      dirs.push(document.documentElement.dataset.vtDir)
      return { finished: new Promise<void>(() => undefined) }
    })
    const { rerender } = render(<Probe screen="library" />)
    rerender(<Probe screen="develop" />)
    expect(screen.getByTestId("shown")).toHaveTextContent("library") // old screen stays for the snapshot
    expect(updates).toHaveLength(1)
    expect(dirs[0]).toBe("forward")
    act(() => updates[0]())
    expect(screen.getByTestId("shown")).toHaveTextContent("develop")
    rerender(<Probe screen="library" />)
    expect(dirs[1]).toBe("back")
  })
})
