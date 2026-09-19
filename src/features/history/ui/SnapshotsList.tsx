/** Snapshots list for the active develop image (PRD FR-HIS-003/004). */
import * as React from "react"
import { Camera, RotateCcw, Trash2 } from "lucide-react"
import { useAppStore } from "@shared/store"
import { cn } from "@shared/lib/cn"
import { formatDate } from "@shared/lib/format"
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label
} from "@shared/ui"

export function SnapshotsList({ headless = false }: { headless?: boolean } = {}): React.JSX.Element {
  const snapshots = useAppStore(s => s.catalog.images.find(i => i.id === s.editor.editingImageId)?.snapshots)
  const restoreSnapshot = useAppStore(s => s.editor.restoreSnapshot)
  const deleteSnapshot = useAppStore(s => s.editor.deleteSnapshot)
  const createSnapshot = useAppStore(s => s.editor.createSnapshot)

  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [name, setName] = React.useState("")

  React.useEffect(() => {
    if (dialogOpen) setName("")
  }, [dialogOpen])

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
        {!headless && <span className="text-xs font-semibold text-foreground">Snapshots</span>}
        <Button
          variant="ghost"
          size="sm"
          className="h-6 gap-1 px-1.5 text-xs [&_svg]:size-3.5"
          onClick={() => setDialogOpen(true)}
        >
          <Camera aria-hidden="true" />
          New Snapshot
        </Button>
      </div>

      {!snapshots || snapshots.length === 0 ? (
        <p className="px-2 py-2 text-xs text-muted-foreground">No snapshots yet.</p>
      ) : (
        <ul className="py-1">
          {snapshots.map(snap => (
            <li key={snap.id} className="group flex min-h-11 items-center gap-1 px-2 md:min-h-7">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs text-foreground">{snap.name}</p>
                <p className="truncate text-[10px] text-muted-foreground">{formatDate(snap.createdAt)}</p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 [&_svg]:size-3.5"
                aria-label={`Restore snapshot ${snap.name}`}
                onClick={() => restoreSnapshot(snap.id)}
              >
                <RotateCcw aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 shrink-0 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 [&_svg]:size-3.5"
                aria-label={`Delete snapshot ${snap.name}`}
                onClick={() => {
                  if (window.confirm(`Delete snapshot "${snap.name}"?`)) {
                    deleteSnapshot(snap.id)
                  }
                }}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>New Snapshot</DialogTitle>
            <DialogDescription>Save the current edit state as a named snapshot.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="snapshot-name" className="text-xs">
              Name
            </Label>
            <Input
              id="snapshot-name"
              value={name}
              onChange={e => setName(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter") create()
              }}
              placeholder="e.g. Before B&W conversion"
              className="h-8 text-sm"
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" size="sm" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={create} disabled={!name.trim()}>
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
