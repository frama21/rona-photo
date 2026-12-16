/** A settings preview needs a project and a renderer; without them it renders nothing. */
import { describe, it, expect, vi } from "vitest"

const readAsset = vi.fn(async (..._a: unknown[]) => new Blob(["jpg"]))
vi.mock("@/core/storage/services/storage.service", () => ({
  storage: { readAsset: (...a: unknown[]) => readAsset(...a) }
}))

import { SettingsPreviewRenderer } from "../../../services/settings-preview.service"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"

describe("SettingsPreviewRenderer", () => {
  it("renders nothing without a project, or when aborted before its turn", async () => {
    const loadSource = vi.fn()
    const preview = new SettingsPreviewRenderer({ gpuPreference: () => "auto", projectId: () => null, loadSource })
    const image = { id: "a", isRaw: false, editSettings: createDefaultEditSettings() } as never
    const settings = createDefaultEditSettings()
    expect(await preview.render(image, settings, [])).toBeNull()
    const aborted = new AbortController()
    aborted.abort()
    expect(await preview.render(image, settings, [], 160, aborted.signal)).toBeNull()
    expect(readAsset).not.toHaveBeenCalled()
    expect(loadSource).not.toHaveBeenCalled()
  })
})
