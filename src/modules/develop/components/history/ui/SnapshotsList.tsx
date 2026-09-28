/** Snapshots list for the active develop image (PRD FR-HIS-003/004). */
import * as React from "react"
import { Camera, RotateCcw, Trash2 } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helper"
import { formatDate } from "@/shared/helpers/format.helper"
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
  IconTooltip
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
          variant="ghost"
          size="sm"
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
        <ul className="py-1">
          {snapshots.map(snap => (
            <li key={snap.id} className="group flex min-h-11 items-center gap-1 px-2 md:min-h-7">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs text-foreground">{snap.name}</p>
                <p className="truncate text-xs text-muted-foreground">{formatDate(snap.createdAt, locale)}</p>
              </div>
              <IconTooltip label={t("history.snapshots-list.restore", { name: snap.name })}>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 [&_svg]:size-3.5"
                  aria-label={t("history.snapshots-list.restore", { name: snap.name })}
                  onClick={() => restoreSnapshot(snap.id)}
                >
                  <RotateCcw aria-hidden="true" />
                </Button>
              </IconTooltip>
              <IconTooltip label={t("history.snapshots-list.delete", { name: snap.name })}>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 [&_svg]:size-3.5"
                  aria-label={t("history.snapshots-list.delete", { name: snap.name })}
                  onClick={() => {
                    void confirmDialog({
                      title: t("history.snapshots-list.confirm-delete", { name: snap.name }),
                      destructive: true
                    }).then(ok => ok && deleteSnapshot(snap.id))
                  }}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </IconTooltip>
            </li>
          ))}
        </ul>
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
            <Button variant="ghost" size="sm" onClick={() => setDialogOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button size="sm" onClick={create} disabled={!name.trim()}>
              {t("common.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
