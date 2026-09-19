import { HistoryPanel, SnapshotsList } from "@features/history"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@shared/ui"
import { CollectionsList } from "./CollectionsList"
import { NavigatorMini } from "./NavigatorMini"

/** All sections start open — this column is for browsing, not focus. */
const DEFAULT_OPEN = ["navigator", "snapshots", "history", "collections"]

/**
 * Develop left panel (UID §7.2) — desktop only. The tool rail moved into the
 * right panel's sections (Crop, Healing, Masking, …); the left side is the
 * browsing/state column: Navigator, Snapshots, History and Collections, each a
 * collapsible section mirroring the right panel's accordion.
 */
export function DevelopLeftPanel(): React.JSX.Element {
  return (
    <aside
      aria-label="Navigator, snapshots, history and collections"
      className="hidden w-60 shrink-0 flex-col overflow-y-auto border-r border-panel-border bg-panel md:flex"
    >
      <Accordion type="multiple" defaultValue={DEFAULT_OPEN}>
        <AccordionItem value="navigator">
          <AccordionTrigger className="px-2">Navigator</AccordionTrigger>
          <AccordionContent className="p-0">
            <NavigatorMini />
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="snapshots">
          <AccordionTrigger className="px-2">Snapshots</AccordionTrigger>
          <AccordionContent className="p-0">
            <SnapshotsList headless />
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="history">
          <AccordionTrigger className="px-2">History</AccordionTrigger>
          <AccordionContent className="p-0">
            <HistoryPanel showSnapshots={false} headless />
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="collections" className="border-b-0">
          <AccordionTrigger className="px-2">Collections</AccordionTrigger>
          <AccordionContent className="p-0">
            <CollectionsList />
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </aside>
  )
}
