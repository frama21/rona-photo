import { HistoryPanel } from "@features/history"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@shared/ui"
import { PresetsPanel } from "@features/presets"
import { MaskingPanel } from "@features/masking"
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

/**
 * Desktop information architecture (UI/UX §5.2, SRS-DSN-008): the accordion holds only the six edit sections; Color
 * carries Color Mix, Grading and LUT as sub-groups. Crop, Healing, Masking and Presets are tool panels opened from
 * the tool rail. (Mobile keeps the flat list above.)
 */
export const EDIT_SECTIONS = ["light", "color", "effects", "detail", "optics", "geometry"] as const
export const TOOL_PANELS = ["crop", "retouch", "masking", "presets"] as const
export type ToolPanelId = (typeof TOOL_PANELS)[number]

export function isToolPanel(value: string): value is ToolPanelId {
  return (TOOL_PANELS as readonly string[]).includes(value)
}

/** Color section on desktop: the basics plus its collapsed sub-groups. */
function ColorSection(): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1">
      <ColorPanel compact={false} />
      <Accordion type="multiple">
        <AccordionItem value="mix">
          <AccordionTrigger className="normal-case">Color Mix</AccordionTrigger>
          <AccordionContent>
            <HSLPanel />
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="grading">
          <AccordionTrigger className="normal-case">Grading</AccordionTrigger>
          <AccordionContent>
            <ColorGradingPanel compact={false} />
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="lut" className="border-b-0">
          <AccordionTrigger className="normal-case">LUT</AccordionTrigger>
          <AccordionContent>
            <LutPanel compact={false} />
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  )
}

/** What the desktop accordion renders for a section: Color is the composed one, the rest come from the flat list. */
export function renderDesktopSection(value: string): React.ReactNode {
  return value === "color" ? <ColorSection /> : renderPanel(value, false)
}

const BY_VALUE = new Map(PANEL_SECTIONS.map(s => [s.value, s]))

export function panelLabel(value: string): string {
  return BY_VALUE.get(value)?.label ?? value
}

export function renderPanel(value: string, compact: boolean): React.ReactNode {
  return BY_VALUE.get(value)?.render(compact) ?? null
}
