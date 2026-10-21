import { HistoryPanel, SnapshotsList } from "@/modules/develop/components/history"
import { PhotoInfo } from "@/modules/develop/components/photo-info"
import { useAppStore } from "@/app/stores"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/ui"
import { CollectionsList } from "./CollectionsList"
import { NavigatorMini } from "./NavigatorMini"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"

/** Info tab: read-only details of the photo being edited. */
function InfoTab(): React.JSX.Element {
  const t = useT()

  const id = useEditorStore(s => s.editingImageId)

  const image = useAppStore(s => {
    return id ? (s.catalog.images.find(i => i.id === id) ?? null) : null
  })
  return image ? (
    <div className="p-2">
      <PhotoInfo image={image} />
    </div>
  ) : (
    <p className="p-2 text-xs text-muted-foreground">{t("develop.develop-left-panel.no-photo-open")}</p>
  )
}

/**
 * Develop left panel (UI/UX §5.2) — desktop only: the Navigator, then tabs for Info, History, Sets and Snapshots (plus the
 * Collections switcher, kept from v1.3.0 — nothing is removed, only regrouped so the first screen is calm).
 */
export function DevelopLeftPanel(): React.JSX.Element {
  const t = useT()

  return (
    <aside
      aria-label={t("develop.develop-left-panel.navigator-snapshots-history-and")}
      className="stagger-in animate-panel-in [view-transition-name:left-panel] hidden w-60 shrink-0 flex-col overflow-y-auto border-r border-panel-border bg-panel md:flex"
    >
      <div className="shrink-0 border-b border-panel-border">
        <p className="px-2 pt-2.5 text-xs font-medium uppercase tracking-wide">
          {t("develop.develop-left-panel.navigator")}
        </p>
        <NavigatorMini />
      </div>
      <Tabs defaultValue="info" className="flex min-h-0 flex-1 flex-col">
        <TabsList className="mx-2 mt-2 w-auto shrink-0 justify-start gap-1">
          <TabsTrigger value="info" className="px-1.5">
            {t("common.info")}
          </TabsTrigger>
          <TabsTrigger value="history" className="px-1.5">
            {t("common.history")}
          </TabsTrigger>
          <TabsTrigger value="collections" className="px-1.5">
            {t("develop.develop-left-panel.sets")}
          </TabsTrigger>
          <TabsTrigger value="snapshots" className="px-1.5">
            {t("common.snapshots")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="snapshots" className="animate-tab-in mt-0 min-h-0 flex-1 overflow-y-auto">
          <SnapshotsList headless />
        </TabsContent>
        <TabsContent value="history" className="animate-tab-in mt-0 min-h-0 flex-1 overflow-y-auto">
          <HistoryPanel showSnapshots={false} headless />
        </TabsContent>
        <TabsContent value="info" className="animate-tab-in mt-0 min-h-0 flex-1 overflow-y-auto">
          <InfoTab />
        </TabsContent>
        <TabsContent value="collections" className="animate-tab-in mt-0 min-h-0 flex-1 overflow-y-auto">
          <CollectionsList />
        </TabsContent>
      </Tabs>
    </aside>
  )
}
