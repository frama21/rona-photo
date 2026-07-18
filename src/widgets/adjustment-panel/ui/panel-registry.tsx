import { HistoryPanel } from "@features/history"
import { PresetsPanel } from "@features/presets"
import { MaskingPanel } from "@widgets/masking-panel"
import { ColorGradingPanel } from "./panels/ColorGradingPanel"
import { ColorPanel } from "./panels/ColorPanel"
import { CropPanel } from "./panels/CropPanel"
import { DetailPanel } from "./panels/DetailPanel"
import { EffectsPanel } from "./panels/EffectsPanel"
import { GeometryPanel } from "./panels/GeometryPanel"
import { HSLPanel } from "./panels/HSLPanel"
import { LightPanel } from "./panels/LightPanel"
import { LutPanel } from "./panels/LutPanel"
import { OpticsPanel } from "./panels/OpticsPanel"
import { RetouchPanel } from "./panels/RetouchPanel"

export interface PanelSection {
  value: string
  label: string
  render: (compact: boolean) => React.ReactNode
}

/**
 * Every Develop panel, in the desktop accordion's order. Shared by the desktop
 * `AdjustmentPanel` (renders all as an accordion) and the mobile
 * `MobileToolPanel` (groups them into base + sub-drawers). One registry keeps
 * the two surfaces in lockstep — a new panel appears in both.
 */
export const PANEL_SECTIONS: PanelSection[] = [
  { value: "light", label: "Light", render: c => <LightPanel compact={c} /> },
  { value: "color", label: "Color", render: c => <ColorPanel compact={c} /> },
  { value: "colorGrading", label: "Color Grading", render: c => <ColorGradingPanel compact={c} /> },
  { value: "hsl", label: "HSL", render: () => <HSLPanel /> },
  { value: "effects", label: "Effects", render: c => <EffectsPanel compact={c} /> },
  { value: "detail", label: "Detail", render: c => <DetailPanel compact={c} /> },
  { value: "optics", label: "Optics", render: c => <OpticsPanel compact={c} /> },
  { value: "geometry", label: "Geometry", render: c => <GeometryPanel compact={c} /> },
  { value: "crop", label: "Crop", render: c => <CropPanel compact={c} /> },
  { value: "retouch", label: "Healing", render: () => <RetouchPanel /> },
  { value: "lut", label: "LUT", render: c => <LutPanel compact={c} /> },
  { value: "masking", label: "Masking", render: () => <MaskingPanel /> },
  { value: "presets", label: "Presets", render: () => <PresetsPanel /> },
  { value: "history", label: "History", render: () => <HistoryPanel /> }
]

const BY_VALUE = new Map(PANEL_SECTIONS.map(s => [s.value, s]))

export function panelLabel(value: string): string {
  return BY_VALUE.get(value)?.label ?? value
}

export function renderPanel(value: string, compact: boolean): React.ReactNode {
  return BY_VALUE.get(value)?.render(compact) ?? null
}
