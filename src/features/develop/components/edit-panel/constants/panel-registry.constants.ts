import { MaskingPanel } from "@/features/develop/components/masking"
import { ColorGradingPanel } from "../components/panels/ColorGradingPanel"
import { ColorPanel } from "../components/panels/ColorPanel"
import { CropPanel } from "../components/panels/CropPanel"
import { DetailPanel } from "../components/panels/DetailPanel"
import { EffectsPanel } from "../components/panels/EffectsPanel"
import { GeometryPanel } from "../components/panels/GeometryPanel"
import { HSLPanel } from "../components/panels/HSLPanel"
import { LightPanel } from "../components/panels/LightPanel"
import { OpticsPanel } from "../components/panels/OpticsPanel"
import { RetouchPanel } from "../components/panels/RetouchPanel"
import { HistorySection } from "../components/HistorySection"
import { LutSection } from "../components/LutSection"
import { PresetsSection } from "../components/PresetsSection"
import { ProfileSection } from "../components/ProfileSection"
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
  { value: "profile", labelKey: "develop.profile.label", Panel: ProfileSection },
  { value: "history", labelKey: "common.history", Panel: HistorySection }
]

/**
 * Desktop information architecture (UI/UX §5.2, SRS-DSN-008), mirroring mobile's Edit tool row: the accordion holds
 * Light, Color, Effects, Detail, Optics, Healing, Profile (render order follows PANEL_SECTIONS); Color carries
 * Color Mix and Grading. Crop (with Geometry), Masking and Presets (with LUT) are tool panels opened from the rail.
 */
export const EDIT_SECTIONS = ["light", "color", "effects", "detail", "optics", "retouch", "profile"] as const
export const TOOL_PANELS = ["crop", "masking", "presets"] as const

export const BY_VALUE = new Map(PANEL_SECTIONS.map(s => [s.value, s]))
