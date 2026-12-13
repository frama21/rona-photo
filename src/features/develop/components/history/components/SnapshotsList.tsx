/** Snapshots list for the active develop image (PRD FR-HIS-003/004). */
import * as React from "react"
import { Camera, RotateCcw, Trash2 } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { renderSettingsPreview } from "@/shared/services/catalog"
import type { Snapshot } from "@/shared/entities/image-record"
import { cn } from "@/shared/helpers/cn.helpers"
import { formatDate } from "@/shared/helpers/format.helpers"
import {
  Button,
  confirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  ListRow,
  PreviewPane
} from "@/shared/components/ui"
import { useLocale, useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"

export function SnapshotsList({ headless = false }: { headless?: boolean } = {}): React.JSX.Element {
  const t = useT()
  const locale = useLocale()

  const editingId = useEditorStore(s => s.editingImageId)

  const snapshots = useAppStore(s => s.catalog.images.find(i => i.id === editingId)?.snapshots)
  const restoreSnapshot = useEditorStore(s => s.restoreSnapshot)
  const deleteSnapshot = useEditorStore(s => s.deleteSnapshot)
  const createSnapshot = useEditorStore(s => s.createSnapshot)

  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [name, setName] = React.useState("")

  // Hover-preview of a snapshot, rendered from its own settings + masks (ADR-0030); a snapshot never changes, so a
  // preview is cached for as long as the list is mounted.
  const [hovered, setHovered] = React.useState<Snapshot | null>(null)
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null)
  const previewCache = React.useRef(new Map<string, string>())
  const img = useAppStore(s => s.catalog.images.find(i => i.id === editingId))

  React.useEffect(() => {
    if (!hovered || !img) {
      setPreviewUrl(null)
      return
    }
    const key = `snapshot:${img.id}:${hovered.id}`
    const cached = previewCache.current.get(key)
    if (cached) {
      setPreviewUrl(cached)
      return
    }
    let cancelled = false
    const abort = new AbortController()
    setPreviewUrl(null)
    void renderSettingsPreview(img, hovered.settings, hovered.masks, undefined, abort.signal).then(url => {
      if (cancelled || !url) return
      previewCache.current.set(key, url)
      setPreviewUrl(url)
    })
    return () => {
      cancelled = true
      abort.abort()
    }
  }, [hovered, img])

  React.useEffect(() => {
    if (dialogOpen) setName("")
  }, [dialogOpen])

  /** Creates a snapshot with the typed name. */
  const create = (): void => {
    const trimmed = name.trim()
    if (!trimmed) return
    createSnapshot(trimmed)
    setDialogOpen(false)
  }

  return (
    <div className="flex flex-col">
      <div
        className={cn(
          "flex items-center px-2 py-1.5",
          headless ? "justify-end" : "justify-between border-b border-panel-border"
        )}
      >
        {!headless && <span className="text-xs font-semibold text-foreground">{t("common.snapshots")}</span>}
        <Button
          variant="text"
          size="small"
          className="h-6 gap-1 px-1.5 text-xs [&_svg]:size-3.5"
          onClick={() => setDialogOpen(true)}
        >
          <Camera aria-hidden="true" />
          {t("history.snapshots-list.new-snapshot")}
        </Button>
      </div>

      {!snapshots || snapshots.length === 0 ? (
        <p className="px-2 py-2 text-xs text-muted-foreground">{t("history.snapshots-list.no-snapshots-yet")}</p>
      ) : (
        <>
          <PreviewPane
            url={previewUrl}
            message={
              hovered ? t("history.history-panel.rendering-preview") : t("history.snapshots-list.hover-snapshot")
            }
            caption={hovered?.name}
          />
          <ul className="py-1">
            {snapshots.map(snap => (
              <ListRow
                key={snap.id}
                label={snap.name}
                meta={formatDate(snap.createdAt, locale)}
                twoLine
                // A touch screen has no hover: tapping the name previews the snapshot instead.
                onSelect={() => setHovered(snap)}
                onHover={on => setHovered(on ? snap : null)}
                actions={[
                  {
                    label: t("history.snapshots-list.restore", { name: snap.name }),
                    icon: <RotateCcw aria-hidden="true" />,
                    onClick: () => restoreSnapshot(snap.id)
                  },
                  {
                    label: t("history.snapshots-list.delete", { name: snap.name }),
                    icon: <Trash2 aria-hidden="true" />,
                    danger: true,
                    onClick: () => {
                      void confirmDialog({
                        title: t("history.snapshots-list.confirm-delete", { name: snap.name }),
                        destructive: true
                      }).then(ok => {
                        if (!ok) return
                        previewCache.current.delete(`snapshot:${editingId}:${snap.id}`)
                        deleteSnapshot(snap.id)
                      })
                    }
                  }
                ]}
              />
            ))}
          </ul>
        </>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("history.snapshots-list.new-snapshot")}</DialogTitle>
            <DialogDescription>{t("history.snapshots-list.save-the-current-edit")}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="snapshot-name" className="text-xs">
              {t("common.name")}
            </Label>
            <Input
              id="snapshot-name"
              value={name}
              onChange={e => setName(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter") create()
              }}
              placeholder={t("history.snapshots-list.e-g-before-b")}
              className="h-8 text-sm"
            />
          </div>
          <DialogFooter>
            <Button variant="text" size="small" onClick={() => setDialogOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button variant="tonal" color="accent" size="small" onClick={create} disabled={!name.trim()}>
              {t("common.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
