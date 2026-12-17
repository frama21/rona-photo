/** Develop's wiring component: the hooks it runs, and the edge swipe that opens the sidebar drawer on a phone. */
import { describe, it, expect, afterEach, beforeEach, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGetter, unstubAllGlobals } from "@/test/globals"
import { act, cleanup, render } from "@testing-library/react"

let onEdgeSwipe: () => void = () => {}
await mockModule("@/shared/hooks", () => ({
  useEdgeSwipe: (cb: () => void) => {
    onEdgeSwipe = cb
  }
}))
const hooks = {
  useFollowActiveImage: vi.fn(),
  usePrefetchNeighbours: vi.fn(),
  useWarmPanels: vi.fn(),
  useEditorEvents: vi.fn(),
  useDevelopShortcuts: vi.fn()
}
await mockModule("@/features/develop/hooks", () => hooks)

import { useAppStore } from "@/app/stores"
import { DevelopEffects } from "../../../components/DevelopEffects"

const media = (desktop: boolean) => stubGetter(window, "matchMedia", () => () => ({ matches: desktop }))
const sidebar = () => useAppStore.getState().ui.sidebarOpen

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  for (const h of Object.values(hooks)) h.mockClear()
})
afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

describe("DevelopEffects", () => {
  it("renders nothing and runs every Develop hook once", () => {
    const { container } = render(<DevelopEffects />)
    expect(container.innerHTML).toBe("")
    for (const h of Object.values(hooks)) expect(h).toHaveBeenCalledTimes(1)
  })

  it.each([
    ["an edge swipe on a phone opens the sidebar drawer when it is closed", false, false, true],
    ["an edge swipe leaves an already open drawer open", false, true, true],
    ["an edge swipe does nothing on a desktop", true, false, false]
  ])("%s", (_name, desktop, wasOpen, isOpen) => {
    media(desktop)
    act(() => useAppStore.setState(s => ({ ui: { ...s.ui, sidebarOpen: wasOpen } })))
    render(<DevelopEffects />)
    act(() => onEdgeSwipe())
    expect(sidebar()).toBe(isOpen)
  })
})
