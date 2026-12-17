/** Settings > Performance: preview resolution, default export quality, GPU backend, export notifications, reset. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"

const toast = vi.fn()
await mockModule("@/shared/components/ui", () => ({ toast }))
let webgpu: Promise<boolean> = Promise.resolve(false)
await mockModule("@/core/render", () => ({ detectWebGPU: () => webgpu }))

const { PerformanceSection } = await import("../../../components/sections")

/** Picks an option of an open Base UI select: the item commits on a click that follows a pointer press. */
const choose = async (trigger: string, option: string) => {
  fireEvent.click(screen.getByRole("combobox", { name: trigger }))
  const item = await screen.findByRole("option", { name: option })
  fireEvent.pointerDown(item)
  fireEvent.click(item)
}

/**
 * Renders the section and lets the WebGPU check settle.
 * @returns The render result.
 */
const mount = async () => {
  const view = render(<PerformanceSection />)
  await act(async () => void (await webgpu))
  return view
}

beforeEach(() => {
  resetStore(["a"])
  toast.mockClear()
  webgpu = Promise.resolve(false)
})
afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

describe("Settings > Performance", () => {
  it("disables the preview resolution and says why while no project is open", async () => {
    useAppStore.getState().catalog.closeProject()
    await mount()
    expect(screen.getByRole("combobox", { name: "Preview resolution" }).hasAttribute("disabled")).toBe(true)
    expect(screen.getByText("Open a project to change its preview resolution.")).toBeInTheDocument()
    expect(screen.getByText("Restores theme, accent, export quality and panel layout.")).toBeInTheDocument()
  })

  it("saves a chosen preview resolution in the project", async () => {
    await mount()
    expect(screen.getByRole("combobox", { name: "Preview resolution" }).textContent).toContain(
      "1920 px — balanced"
    )
    await choose("Preview resolution", "2560 px — sharper")
    expect(useAppStore.getState().catalog.projectSettings.previewResolution).toBe(2560)
    expect(screen.getByRole("combobox", { name: "Preview resolution" }).textContent).toContain("2560 px — sharper")
    expect(screen.queryByText("Open a project to change its preview resolution.")).toBeNull()
  })

  it("changes the default export quality", async () => {
    await mount()
    expect(screen.getByRole("combobox", { name: "Default export quality" }).textContent).toContain(
      "85% — recommended"
    )
    await choose("Default export quality", "60% — web preview")
    expect(useAppStore.getState().ui.defaultExportQuality).toBe(60)
  })

  it("shows a checking line until the WebGPU test finishes, then the result with the Auto note", async () => {
    let settle: (ok: boolean) => void = () => undefined
    webgpu = new Promise(resolve => (settle = resolve))
    render(<PerformanceSection />)
    expect(screen.getByText("Checking WebGPU support…")).toBeInTheDocument()
    await act(async () => settle(true))
    expect(screen.getByText("WebGPU supported on this device.")).toBeInTheDocument()
    expect(screen.getByText(/Auto uses WebGPU, falling back to WebGL2 on failure\./)).toBeInTheDocument()
  })

  it("says Auto uses WebGL2 when WebGPU is not available", async () => {
    await mount()
    expect(screen.getByText("WebGPU not available on this device.")).toBeInTheDocument()
    expect(screen.getByText(/Auto uses WebGL2 here\./)).toBeInTheDocument()
  })

  it("stores the chosen GPU backend and explains a forced one", async () => {
    await mount()
    await choose("GPU rendering backend", "WebGPU")
    expect(useAppStore.getState().ui.gpuBackend).toBe("webgpu")
    expect(screen.getByText(/Forced WebGPU/)).toBeInTheDocument()
    await choose("GPU rendering backend", "WebGL2")
    expect(useAppStore.getState().ui.gpuBackend).toBe("webgl2")
    expect(screen.getByText(/Forced WebGL2\./)).toBeInTheDocument()
  })

  it("does not set state when it unmounts before the WebGPU test finishes", async () => {
    let settle: (ok: boolean) => void = () => undefined
    webgpu = new Promise(resolve => (settle = resolve))
    const { unmount } = render(<PerformanceSection />)
    unmount()
    await act(async () => settle(true)) // would warn about a state update on an unmounted component if it were set
    expect(screen.queryByText("WebGPU supported on this device.")).toBeNull()
  })

  describe("export notifications", () => {
    const notification = (permission: string, request: () => Promise<string>) =>
      stubGlobal(
        "Notification",
        Object.assign(function Notification() {}, { permission, requestPermission: request })
      )

    it("turns on once the browser grants permission", async () => {
      notification("default", async () => "granted")
      await mount()
      fireEvent.click(screen.getByRole("switch", { name: "Notify when export finishes" }))
      await act(async () => void (await Promise.resolve()))
      expect(useAppStore.getState().ui.notifyOnExport).toBe(true)
      expect(toast).not.toHaveBeenCalled()
    })

    it("stays off and says so when the browser blocks notifications", async () => {
      notification("denied", async () => "denied")
      await mount()
      fireEvent.click(screen.getByRole("switch", { name: "Notify when export finishes" }))
      await act(async () => void (await Promise.resolve()))
      expect(useAppStore.getState().ui.notifyOnExport).toBe(false)
      expect(toast.mock.calls[0]?.[0]).toMatchObject({
        type: "info",
        title: "Notifications are blocked in your browser"
      })
    })

    it("turns off without asking for anything", async () => {
      useAppStore.getState().ui.setNotifyOnExport(true)
      const request = vi.fn(async () => "granted")
      notification("default", request)
      await mount()
      fireEvent.click(screen.getByRole("switch", { name: "Notify when export finishes" }))
      expect(useAppStore.getState().ui.notifyOnExport).toBe(false)
      expect(request).not.toHaveBeenCalled()
    })
  })

  describe("reset to defaults", () => {
    it("restores the preferences and the project's preview resolution, and confirms", async () => {
      useAppStore.getState().ui.setDefaultExportQuality(60)
      useAppStore.getState().catalog.updateProjectSettings({ previewResolution: 3840 })
      await mount()
      expect(
        screen.getByText(
          "Restores theme, accent, export quality and panel layout, plus this project's preview resolution."
        )
      ).toBeInTheDocument()
      fireEvent.click(screen.getByRole("button", { name: "Reset to defaults" }))
      expect(useAppStore.getState().ui.defaultExportQuality).toBe(85)
      expect(useAppStore.getState().catalog.projectSettings.previewResolution).toBe(1920)
      expect(toast.mock.calls[0]?.[0]).toMatchObject({ type: "success", title: "Settings reset to defaults" })
    })

    it("leaves the project alone when none is open", async () => {
      useAppStore.getState().ui.setDefaultExportQuality(60)
      useAppStore.getState().catalog.closeProject()
      const before = useAppStore.getState().catalog.projectSettings.previewResolution
      await mount()
      fireEvent.click(screen.getByRole("button", { name: "Reset to defaults" }))
      expect(useAppStore.getState().ui.defaultExportQuality).toBe(85)
      expect(useAppStore.getState().catalog.projectSettings.previewResolution).toBe(before)
    })
  })

  it("shows the developer tools in a dev build", async () => {
    await mount()
    expect(screen.getByRole("button", { name: "Seed demo catalog" })).toBeInTheDocument()
  })
})
