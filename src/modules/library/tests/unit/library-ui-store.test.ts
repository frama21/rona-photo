import { describe, it, expect, afterEach } from "vitest"
import { request } from "@/shared/events"
import { renderHook } from "@testing-library/react"
import { useLibraryUiStore } from "../../stores/library-ui.store"
import { useCloseDrawerOnBack } from "../../hooks/use-close-drawer-on-back.hook"

afterEach(() => useLibraryUiStore.setState({ selectionMode: false, mobileSidebarOpen: false }))

describe("library UI store", () => {
  it("holds selection mode and the drawer, both starting off", () => {
    expect(useLibraryUiStore.getState()).toMatchObject({ selectionMode: false, mobileSidebarOpen: false })
    useLibraryUiStore.getState().setSelectionMode(true)
    expect(useLibraryUiStore.getState().selectionMode).toBe(true)
  })

  it("Back closes the open drawer only while its component is mounted", () => {
    const { unmount } = renderHook(() => useCloseDrawerOnBack())
    expect(request("back", undefined)).toBe(false)
    useLibraryUiStore.getState().setMobileSidebarOpen(true)
    expect(request("back", undefined)).toBe(true)
    expect(useLibraryUiStore.getState().mobileSidebarOpen).toBe(false)
    unmount()
    useLibraryUiStore.getState().setMobileSidebarOpen(true)
    expect(request("back", undefined)).toBe(false)
  })
})
