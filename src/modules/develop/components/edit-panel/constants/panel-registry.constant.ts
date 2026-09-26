import { MaskingPanel } from "@/modules/develop/components/masking"
import { ColorGradingPanel } from "../ui/panels/ColorGradingPanel"
import { ColorPanel } from "../ui/panels/ColorPanel"
import { CropPanel } from "../ui/panels/CropPanel"
import { DetailPanel } from "../ui/panels/DetailPanel"
import { EffectsPanel } from "../ui/panels/EffectsPanel"
import { GeometryPanel } from "../ui/panels/GeometryPanel"
import { HSLPanel } from "../ui/panels/HSLPanel"
import { LightPanel } from "../ui/panels/LightPanel"
import { OpticsPanel } from "../ui/panels/OpticsPanel"
import { RetouchPanel } from "../ui/panels/RetouchPanel"
import { HistorySection } from "../ui/HistorySection"
import { LutSection } from "../ui/LutSection"
import { PresetsSection } from "../ui/PresetsSection"
import type { PanelSection } from "../types/panel-registry.types"

/**
 * Every Develop panel, in the desktop accordion's order. Shared by the desktop
 * `AdjustmentPanel` (renders all as an accordion) and the mobile
 * `MobileToolPanel` (groups them into base + sub-drawers). One registry keeps
 * the two surfaces in lockstep — a new panel appears in both.
 */
export const PANEL_SECTIONS: PanelSection[] = [
  { value: "light", labelKey: "develop.panel.light", Panel: LightPanel },
  { value: "color", labelKey: "common.color", Panel: ColorPanel },
  { value: "colorGrading", labelKey: "develop.panel.colorgrading", Panel: ColorGradingPanel },
  // HSLPanel takes only an optional `onDone`; the extra `compact` prop is ignored.
  { value: "hsl", labelKey: "develop.panel.hsl", Panel: HSLPanel as PanelSection["Panel"] },
  { value: "effects", labelKey: "develop.panel.effects", Panel: EffectsPanel },
  { value: "detail", labelKey: "common.detail", Panel: DetailPanel },
  { value: "optics", labelKey: "develop.panel.optics", Panel: OpticsPanel },
  { value: "geometry", labelKey: "develop.panel.geometry", Panel: GeometryPanel },
  { value: "crop", labelKey: "develop.panel.crop", Panel: CropPanel },
  { value: "retouch", labelKey: "common.healing", Panel: RetouchPanel },
  { value: "lut", labelKey: "common.lut", Panel: LutSection },
  { value: "masking", labelKey: "common.masking", Panel: MaskingPanel },
  { value: "presets", labelKey: "common.presets", Panel: PresetsSection },
  { value: "history", labelKey: "common.history", Panel: HistorySection }
]

/**
 * Desktop information architecture (UI/UX §5.2, SRS-DSN-008): the accordion holds only the six edit sections; Color
 * carries Color Mix, Grading and LUT as sub-groups. Crop, Healing, Masking and Presets are tool panels opened from
 * the tool rail. (Mobile keeps the flat list above.)
 */
export const EDIT_SECTIONS = ["light", "color", "effects", "detail", "optics", "geometry"] as const
export const TOOL_PANELS = ["crop", "retouch", "masking", "presets"] as const

export const BY_VALUE = new Map(PANEL_SECTIONS.map(s => [s.value, s]))
