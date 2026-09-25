import { ChipTabs } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { panelLabel, renderPanel } from "./panel-registry"
import { isEditTool } from "../helpers/edit-tools.helper"
import { useEditorStore } from "../../../stores/editor.store"

/**
 * Panels behind each non-Edit bottom-nav tab (UID §8.2). A tab with more than one panel shows them as chips, so
 * nothing is ever a drill-down that needs a Back button. Keys match the bottom-nav section ids (see MobileToolbar).
 */
const GROUPS: Record<string, string[]> = {
  masks: ["masking"],
  presets: ["presets", "lut", "history"],
  crop: ["crop", "geometry"]
}

/**
 * Mobile sheet content: one Edit tool's panel, or a bottom tab's panels. No titles — the selected tool or chip already
 * names what's shown. Re-keyed per tool/tab so switching slides the new content in.
 */
export function MobileToolPanel({ activeSection }: { activeSection: string }): React.JSX.Element {
  const t = useT()

  if (isEditTool(activeSection)) {
    return (
      <div key={activeSection} className="animate-sub-in">
        {renderPanel(activeSection, true)}
      </div>
    )
  }

  const panels = GROUPS[activeSection] ?? GROUPS.masks
  if (panels.length === 1) return <div key={activeSection}>{renderPanel(panels[0], true)}</div>

  return (
    <ChipTabs
      key={activeSection}
      aria-label={panelLabel(t, panels[0])}
      tabs={panels.map(id => ({ value: id, label: panelLabel(t, id), content: renderPanel(id, true) }))}
      // Crop is the one panel that drives a viewer tool; leaving it (e.g. to Geometry) must not leave its overlay up.
      onValueChange={id => useEditorStore.getState().setActiveTool(id === "crop" ? "crop" : "none")}
    />
  )
}
