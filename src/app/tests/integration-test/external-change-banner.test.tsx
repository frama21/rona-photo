/** The "changed outside" banner (design-system: Banner, "Diubah dari luar"). */
import { afterEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { ProjectBanners } from "../../router/layouts/banners/ProjectBanners"

const reload = vi.fn()
const keep = vi.fn()
await mockModule("@/shared/services/catalog", () => ({
  catalogRoot: () => null,
  hasValidBackup: async () => false,
  recoverFromBanner: async () => true,
  reloadFromDisk: () => reload(),
  keepMine: () => keep()
}))

afterEach(() => {
  cleanup()
  useAppStore.setState(useAppStore.getInitialState(), true)
})

describe("changed outside banner", () => {
  it("offers Reload and Keep mine, with no close button", () => {
    render(<ProjectBanners />)
    expect(screen.queryByText("Project changed outside RONA")).toBeNull()
    act(() => useAppStore.getState().status.setExternalDbChange(true))
    expect(screen.getByText("Project changed outside RONA")).toBeInTheDocument()
    expect(screen.getByText(/You have unsaved changes here/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Reload" }))
    expect(reload).toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Keep mine" }))
    expect(keep).toHaveBeenCalled()
    expect(screen.getAllByRole("button")).toHaveLength(2)
  })
})
