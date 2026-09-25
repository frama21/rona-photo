import { lazy, Suspense } from "react"
import type { MessageKey, t as Translate } from "@/shared/i18n"
import { HistoryPanel } from "@/modules/develop/components/history"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/shared/components/ui"
import { MaskingPanel } from "@/modules/develop/components/masking"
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
import { useT } from "@/shared/i18n"

// Loaded when the Presets panel first opens, not with Develop (keeps the develop chunk in budget).
const PresetsPanel = lazy(() =>
  import("@/modules/develop/components/presets").then(m => ({ default: m.PresetsPanel }))
)
// Mobile: LUTs live under Presets as a filmstrip (desktop keeps the LUT group in Color).
const LutGallery = lazy(() =>
  import("@/modules/develop/components/presets").then(m => ({ default: m.LutGallery }))
)

interface PanelSection {
  value: string
  labelKey: MessageKey
  render: (compact: boolean) => React.ReactNode
}

/**
 * Every Develop panel, in the desktop accordion's order. Shared by the desktop
 * `AdjustmentPanel` (renders all as an accordion) and the mobile
 * `MobileToolPanel` (groups them into base + sub-drawers). One registry keeps
 * the two surfaces in lockstep — a new panel appears in both.
 */
export const PANEL_SECTIONS: PanelSection[] = [
  { value: "light", labelKey: "develop.panel.light", render: () => <LightPanel /> },
  { value: "color", labelKey: "common.color", render: c => <ColorPanel compact={c} /> },
  {
    value: "colorGrading",
    labelKey: "develop.panel.colorgrading",
    render: c => <ColorGradingPanel compact={c} />
  },
  { value: "hsl", labelKey: "develop.panel.hsl", render: () => <HSLPanel /> },
  { value: "effects", labelKey: "develop.panel.effects", render: c => <EffectsPanel compact={c} /> },
  { value: "detail", labelKey: "common.detail", render: c => <DetailPanel compact={c} /> },
  { value: "optics", labelKey: "develop.panel.optics", render: c => <OpticsPanel compact={c} /> },
  { value: "geometry", labelKey: "develop.panel.geometry", render: c => <GeometryPanel compact={c} /> },
  { value: "crop", labelKey: "develop.panel.crop", render: c => <CropPanel compact={c} /> },
  { value: "retouch", labelKey: "common.healing", render: c => <RetouchPanel compact={c} /> },
  {
    value: "lut",
    labelKey: "common.lut",
    render: c =>
      c ? (
        <Suspense fallback={null}>
          <LutGallery />
        </Suspense>
      ) : (
        <LutPanel />
      )
  },
  { value: "masking", labelKey: "common.masking", render: c => <MaskingPanel compact={c} /> },
  {
    value: "presets",
    labelKey: "common.presets",
    render: c => (
      <Suspense fallback={null}>
        <PresetsPanel compact={c} />
      </Suspense>
    )
  },
  {
    value: "history",
    labelKey: "common.history",
    render: c => (c ? <HistoryPanel showSnapshots={false} headless /> : <HistoryPanel />)
  }
]

/**
 * Desktop information architecture (UI/UX §5.2, SRS-DSN-008): the accordion holds only the six edit sections; Color
 * carries Color Mix, Grading and LUT as sub-groups. Crop, Healing, Masking and Presets are tool panels opened from
 * the tool rail. (Mobile keeps the flat list above.)
 */
export const EDIT_SECTIONS = ["light", "color", "effects", "detail", "optics", "geometry"] as const
const TOOL_PANELS = ["crop", "retouch", "masking", "presets"] as const
type ToolPanelId = (typeof TOOL_PANELS)[number]

/**
 * Whether a value is a mobile tool panel id.
 * @param value - The id.
 * @returns True for a tool panel.
 */
export function isToolPanel(value: string): value is ToolPanelId {
  return (TOOL_PANELS as readonly string[]).includes(value)
}

/** Color section on desktop: the basics plus its collapsed sub-groups. */
function ColorSection(): React.JSX.Element {
  const t = useT()

  return (
    <div className="flex flex-col gap-1">
      <ColorPanel />
      <Accordion type="multiple">
        <AccordionItem value="mix">
          <AccordionTrigger className="normal-case">{t("develop.panel-registry.color-mix")}</AccordionTrigger>
          <AccordionContent>
            <HSLPanel />
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="grading">
          <AccordionTrigger className="normal-case">{t("develop.panel-registry.grading")}</AccordionTrigger>
          <AccordionContent>
            <ColorGradingPanel compact={false} />
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="lut" className="border-b-0">
          <AccordionTrigger className="normal-case">{t("common.lut")}</AccordionTrigger>
          <AccordionContent>
            <LutPanel />
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  )
}

/**
 * What the desktop accordion renders for a section: Color is the composed one, the rest come from the flat list.
 * @param value - The section id.
 * @returns The section's content.
 */
export function renderDesktopSection(value: string): React.ReactNode {
  return value === "color" ? <ColorSection /> : renderPanel(value, false)
}

const BY_VALUE = new Map(PANEL_SECTIONS.map(s => [s.value, s]))

/**
 * The translated label of a panel.
 * @param t - The translate function.
 * @param value - The panel id.
 * @returns The label, or the id when unknown.
 */
export function panelLabel(t: typeof Translate, value: string): string {
  const section = BY_VALUE.get(value)
  return section ? t(section.labelKey) : value
}

/**
 * Renders one panel from the registry.
 * @param value - The panel id.
 * @param compact - Use the mobile layout.
 * @returns The panel, or null when unknown.
 */
export function renderPanel(value: string, compact: boolean): React.ReactNode {
  return BY_VALUE.get(value)?.render(compact) ?? null
}
