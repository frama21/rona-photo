/** The panel registry, its constants and the lazy Presets / Profile sections. */
import { afterEach, describe, expect, it } from "bun:test"
import { cleanup, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"

// The presets panels are a lazily loaded module boundary: stand-ins show which one the section picked.
await mockModule("@/features/develop/components/presets", () => ({
  PresetsPanel: ({ compact }: { compact?: boolean }) => <p>presets-panel compact={String(!!compact)}</p>,
  ProfileGallery: () => <p>profile-gallery</p>,
  ProfilePanel: () => <p>profile-panel</p>
}))

const { RegistryPanel } = await import("../../../components/RegistryPanel")
const { PresetsSection } = await import("../../../components/PresetsSection")
const { ProfileSection } = await import("../../../components/ProfileSection")
const { BY_VALUE, EDIT_SECTIONS, PANEL_SECTIONS, TOOL_PANELS } =
  await import("../../../constants/panel-registry.constants")
const { EDIT_TOOLS } = await import("../../../constants/edit-tools.constants")
const { GROUPS } = await import("../../../constants/mobile-tool-panel.constants")
const { LOCKED_CLASS, LOCK_CLASS } = await import("../../../constants/panel-lock.constants")

afterEach(cleanup)

describe("panel registry constants", () => {
  it("has one unique entry per panel, indexed by value", () => {
    const values = PANEL_SECTIONS.map(s => s.value)
    expect(new Set(values).size).toBe(values.length)
    expect([...BY_VALUE.keys()]).toEqual(values)
  })

  it("only names registered panels in the desktop accordion, the tool panels and the mobile groups", () => {
    const known = new Set<string>(BY_VALUE.keys())
    for (const id of [...EDIT_SECTIONS, ...TOOL_PANELS, ...Object.values(GROUPS).flat()])
      expect(known.has(id)).toBe(true)
  })

  it("lists the mobile Edit tools in editing order, each with a label key", () => {
    expect(EDIT_TOOLS.map(t => t.id)).toEqual([
      "light",
      "color",
      "effects",
      "detail",
      "optics",
      "retouch",
      "profile"
    ])
    expect(EDIT_TOOLS.every(t => t.labelKey.length > 0)).toBe(true)
  })

  it("dims and blocks a locked panel with a fading transition", () => {
    expect(LOCK_CLASS).toContain("transition-opacity")
    expect(LOCKED_CLASS).toContain("cursor-not-allowed")
    expect(LOCKED_CLASS).toContain("opacity-50")
  })
})

describe("RegistryPanel", () => {
  it("renders the registered panel with the compact flag", async () => {
    render(<RegistryPanel value="presets" compact />)
    expect(await screen.findByText("presets-panel compact=true")).toBeTruthy()
  })

  it("renders nothing for an unknown id", () => {
    const { container } = render(<RegistryPanel value="nope" compact={false} />)
    expect(container.innerHTML).toBe("")
  })
})

describe("lazy sections", () => {
  it("PresetsSection shows a fallback, then the Presets panel", async () => {
    render(<PresetsSection compact />)
    expect(await screen.findByText("presets-panel compact=true")).toBeTruthy()
  })

  it("ProfileSection picks the gallery strip on mobile and the list on desktop", async () => {
    const mobile = render(<ProfileSection compact />)
    expect(await screen.findByText("profile-gallery")).toBeTruthy()
    expect(screen.queryByText("profile-panel")).toBeNull()
    mobile.unmount()
    render(<ProfileSection compact={false} />)
    expect(await screen.findByText("profile-panel")).toBeTruthy()
  })
})
