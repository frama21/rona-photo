/**
 * Information architecture (SRS-DSN-008, UI/UX §5.2): every v1.3.0 tool is reachable from the Develop screen in at
 * most two interactions. Each row is [what to click, in order] → a landmark that proves the tool is on screen.
 */
import { test, expect, type Page } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

const rail = (page: Page, name: string) =>
  page.getByRole("toolbar", { name: "Tools" }).getByRole("button", { name })
const section = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).first()
const slider = (page: Page, name: string) => page.getByRole("slider", { name, exact: true })

interface Path {
  tool: string
  /** at most two steps */
  steps: Array<(page: Page) => Promise<void>>
  landmark: (page: Page) => ReturnType<Page["getByRole"]>
}

const PATHS: Path[] = [
  { tool: "Light (Exposure)", steps: [], landmark: p => slider(p, "Exposure") },
  { tool: "Auto", steps: [], landmark: p => p.getByRole("button", { name: /^Auto$/ }) },
  { tool: "Color (Temp)", steps: [p => section(p, "Color").click()], landmark: p => slider(p, "Temp") },
  {
    tool: "Color mix (HSL)",
    steps: [p => section(p, "Color").click(), p => section(p, "Color mix").click()],
    landmark: p => p.getByRole("tab", { name: /hue/i }).first()
  },
  {
    tool: "Grading (wheels)",
    steps: [p => section(p, "Color").click(), p => section(p, "Grading").click()],
    landmark: p => p.getByRole("slider", { name: "Midtones hue and saturation" })
  },
  {
    tool: "LUT",
    steps: [p => rail(p, "Presets").click()],
    landmark: p => p.getByRole("button", { name: /Import LUT/ })
  },
  { tool: "Effects (Clarity)", steps: [p => section(p, "Effects").click()], landmark: p => slider(p, "Clarity") },
  { tool: "Detail (Sharpening)", steps: [p => section(p, "Detail").click()], landmark: p => slider(p, "Radius") },
  {
    tool: "Optics (Distortion)",
    steps: [p => section(p, "Optics").click()],
    landmark: p => slider(p, "Distortion")
  },
  {
    tool: "Geometry (Rotate)",
    steps: [p => rail(p, "Crop & Straighten").click(), p => section(p, "Geometry").click()],
    landmark: p => slider(p, "Rotate")
  },
  {
    tool: "Crop",
    steps: [p => rail(p, "Crop & Straighten").click()],
    landmark: p => p.getByRole("combobox", { name: "Crop aspect ratio" }).first()
  },
  {
    tool: "Healing (heal, clone, red-eye)",
    steps: [p => section(p, "Healing").click()],
    landmark: p =>
      p
        .getByRole("group", { name: "Retouch tool" })
        .or(p.getByRole("button", { name: "Red eye" }))
        .first()
  },
  {
    tool: "Masking (brush, gradients, AI)",
    steps: [p => rail(p, "Masking").click()],
    landmark: p => p.getByRole("button", { name: "Create mask" })
  },
  {
    tool: "Presets",
    steps: [p => rail(p, "Presets").click()],
    landmark: p => p.getByRole("button", { name: /^Save$/ })
  },
  {
    tool: "Snapshots",
    steps: [p => p.getByRole("tab", { name: "Snapshots" }).click()],
    landmark: p => p.getByRole("button", { name: /New snapshot/ })
  },
  { tool: "History", steps: [], landmark: p => p.getByRole("tab", { name: "History", selected: true }) },
  {
    tool: "Info",
    steps: [p => p.getByRole("tab", { name: "Info" }).click()],
    landmark: p => p.getByText("Camera & Exposure")
  },
  {
    tool: "Collections",
    steps: [p => p.getByRole("tab", { name: "Sets" }).click()],
    landmark: p => p.getByText(/All photos/).first()
  },
  { tool: "Export", steps: [], landmark: p => p.getByRole("button", { name: "Export", exact: true }).first() }
]

test("every tool is reachable in at most two interactions", async ({ page }) => {
  test.setTimeout(240_000)
  await createProjectWithPhoto(page, "reach")
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })

  for (const path of PATHS) {
    expect(path.steps.length, `${path.tool}: more than two interactions`).toBeLessThanOrEqual(2)
    // start each path from the resting screen: edit sections, Light open, History tab
    await rail(page, "Edit")
      .click()
      .catch(() => undefined)
    if ((await rail(page, "Edit").getAttribute("aria-pressed")) !== "true") await rail(page, "Edit").click()
    await page.getByRole("tab", { name: "History" }).click()
    for (const step of path.steps) await step(page)
    await expect(path.landmark(page), path.tool).toBeVisible({ timeout: 10_000 })
  }
})
