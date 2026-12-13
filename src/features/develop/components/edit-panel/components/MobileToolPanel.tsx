import { useRef } from "react"
import { ChipTabs } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { panelLabel } from "../helpers/panel-registry.helpers"
import { RegistryPanel } from "./RegistryPanel"
import { isEditTool } from "../helpers/edit-tools.helpers"
import { useEditorStore } from "../../../stores/editor.store"
import { EDIT_TOOLS } from "../constants/edit-tools.constants"
import { GROUPS } from "@/features/develop/components/edit-panel/constants/mobile-tool-panel.constants"

/**
 * Mobile sheet content: one Edit tool's panel, or a bottom tab's panels. No titles — the selected tool or chip already
 * names what's shown. Re-keyed per tool/tab so switching slides the new content in.
 */
export function MobileToolPanel({ activeSection }: Readonly<{ activeSection: string }>): React.JSX.Element {
  const t = useT()
  // The new tool slides in from the side it sits on in the row: from the right when going to a later tool, else from the left.
  const lastIndex = useRef(-1)
  const index = EDIT_TOOLS.findIndex(tool => tool.id === activeSection)
  const from = index >= lastIndex.current ? "14px" : "-14px"
  if (index >= 0) lastIndex.current = index

  if (isEditTool(activeSection)) {
    return (
      <div key={activeSection} className="animate-sub-in" style={{ "--sub-from": from } as React.CSSProperties}>
        <RegistryPanel value={activeSection} compact />
      </div>
    )
  }

  const panels = GROUPS[activeSection] ?? GROUPS.masks
  if (panels.length === 1)
    return (
      <div key={activeSection}>
        <RegistryPanel value={panels[0]} compact />
      </div>
    )

  return (
    <ChipTabs
      key={activeSection}
      aria-label={panelLabel(t, panels[0])}
      tabs={panels.map(id => ({
        value: id,
        label: panelLabel(t, id),
        content: <RegistryPanel value={id} compact />
      }))}
      // Crop is the one panel that drives a viewer tool; leaving it (e.g. to Geometry) must not leave its overlay up.
      onValueChange={id => useEditorStore.getState().setActiveTool(id === "crop" ? "crop" : "none")}
    />
  )
}
