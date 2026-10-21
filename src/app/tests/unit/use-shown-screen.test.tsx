/** The screen follows the app at once without View Transitions, and swaps inside one (forward/back) with them. */
import { describe, it, expect, vi, afterEach } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"
import { useShownScreen } from "../../router/hooks/use-shown-screen.hook"
import type { AppView } from "@/app/stores"

vi.mock("../../router/services/route-preload.service", () => ({ preloadRoutes: () => Promise.resolve() }))

type Doc = { startViewTransition?: unknown }
const doc = document as unknown as Doc

afterEach(() => {
  cleanup()
  delete doc.startViewTransition
  vi.unstubAllGlobals()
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
    vi.stubGlobal("matchMedia", () => ({ matches: false }))
    const { rerender } = render(<Probe screen="welcome" />)
    rerender(<Probe screen="library" />)
    expect(screen.getByTestId("shown")).toHaveTextContent("library")
  })

  it("with them it keeps the old screen until the transition callback runs, then swaps and reports the direction", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }))
    const calls: { update: () => Promise<void> | void; dir: string | undefined }[] = []
    doc.startViewTransition = vi.fn((update: () => Promise<void> | void) => {
      calls.push({ update, dir: document.documentElement.dataset.vtDir })
      return { finished: new Promise<void>(() => undefined) }
    })
    const { rerender } = render(<Probe screen="library" />)
    rerender(<Probe screen="develop" />)
    expect(screen.getByTestId("shown")).toHaveTextContent("library") // old screen stays for the snapshot
    expect(calls).toHaveLength(1)
    expect(calls[0].dir).toBe("forward")
    await act(async () => {
      await calls[0].update()
    })
    expect(screen.getByTestId("shown")).toHaveTextContent("develop")

    rerender(<Probe screen="library" />)
    expect(calls.at(-1)!.dir).toBe("back")
  })
})
