import { describe, it, expect, afterEach, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { useAppStore } from "@/app/stores"

const mocks = { backup: true, recover: vi.fn(async () => true) }
await mockModule("@/shared/services/catalog", () => ({
  catalogRoot: () => ({}),
  hasValidBackup: async () => mocks.backup,
  recoverFromBanner: mocks.recover
}))
import { ProjectBanners } from "../../router/layouts/banners/ProjectBanners"

afterEach(() => {
  cleanup()
  mocks.recover.mockClear()
  useAppStore.setState(useAppStore.getInitialState(), true)
})

const corrupt = () => act(() => useAppStore.getState().catalog.setCatalogStatus("corrupt"))

describe("damaged shared catalog banner (E2-8)", () => {
  it("offers restoring the backup, and only that, when it is valid", async () => {
    mocks.backup = true
    render(<ProjectBanners />)
    corrupt()

    expect(await screen.findByRole("alert")).toHaveTextContent("Shared catalog is damaged")
    expect(screen.queryByRole("button", { name: "Start a new catalog" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Restore from backup" }))
    expect(mocks.recover).toHaveBeenCalledWith("backup")
  })

  it("offers a new catalog without a valid backup, and the close button hides it", async () => {
    mocks.backup = false
    render(<ProjectBanners />)
    corrupt()
    fireEvent.click(await screen.findByRole("button", { name: "Start a new catalog" }))
    expect(mocks.recover).toHaveBeenCalledWith("fresh")
    await waitFor(() => expect(screen.getByRole("button", { name: "Hide for this session" })).toBeEnabled())
    fireEvent.click(screen.getByRole("button", { name: "Hide for this session" }))
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("shows nothing for a catalog that is fine", () => {
    const { container } = render(<ProjectBanners />)
    expect(container).toBeEmptyDOMElement()
  })
})
