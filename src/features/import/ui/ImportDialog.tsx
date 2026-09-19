/**
 * Import dialog (UID §14.2, PRD FR-CAT-002): drag & drop of files/folders,
 * file/folder pickers, duplicate skipping, and progress reporting.
 */
import { useRef, useState } from "react"
import { FolderOpen, FolderPlus, ImagePlus, Upload, X } from "lucide-react"
import { useAppStore } from "@shared/store"
import { attachSidecars, createOpfsProject, importFiles, toScannedFiles } from "@features/catalog"
import type { ImportSummary } from "@features/catalog"
import {
  fileExtension,
  pickDirectory,
  scanDirectory,
  sidecarInfo,
  supportsFileSystemAccess,
  type ScannedFile
} from "@shared/api/filesystem-api"
import { IMPORTABLE_EXTENSIONS } from "@shared/config/constants"
import { cn } from "@shared/lib/cn"
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  Progress,
  toast
} from "@shared/ui"

const ACCEPT = "image/*,.cr2,.cr3,.nef,.nrw,.arw,.raf,.orf,.rw2,.dng,.tif,.tiff,.heic,.heif"

// ---- Legacy webkit entry traversal (drag & drop of folders) --------------

function readAllEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    const all: FileSystemEntry[] = []
    const readBatch = () => {
      reader.readEntries(batch => {
        if (batch.length === 0) {
          resolve(all)
        } else {
          all.push(...batch)
          readBatch()
        }
      }, reject)
    }
    readBatch()
  })
}

async function walkEntry(
  entry: FileSystemEntry,
  prefix: string,
  recursive: boolean,
  out: ScannedFile[]
): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject))
    // Keep sidecars too — attachSidecars pairs them to their image afterwards.
    if (IMPORTABLE_EXTENSIONS.has(fileExtension(file.name)) || sidecarInfo(file.name)) {
      out.push({ file, relativePath: prefix + file.name })
    }
  } else if (entry.isDirectory && (recursive || prefix === "")) {
    // Always enter a directly dropped folder; recurse deeper only when asked.
    const children = await readAllEntries((entry as FileSystemDirectoryEntry).createReader())
    for (const child of children) {
      await walkEntry(child, `${prefix}${entry.name}/`, recursive, out)
    }
  }
}

function dedupeMerge(prev: ScannedFile[], next: ScannedFile[]): ScannedFile[] {
  const seen = new Set(prev.map(f => `${f.relativePath}:${f.file.size}`))
  return [...prev, ...next.filter(f => !seen.has(`${f.relativePath}:${f.file.size}`))]
}

function summaryDescription(summary: ImportSummary): string {
  const parts: string[] = []
  if (summary.skippedDuplicates > 0) {
    parts.push(
      `${summary.skippedDuplicates} suspected duplicate${summary.skippedDuplicates === 1 ? "" : "s"} skipped`
    )
  }
  if (summary.rawCataloged > 0) {
    parts.push(
      `${summary.rawCataloged} RAW file${summary.rawCataloged === 1 ? "" : "s"} cataloged — RAW decoding lands in Phase 3`
    )
  }
  const otherUnsupported = summary.unsupported - summary.rawCataloged
  if (otherUnsupported > 0) {
    parts.push(`${otherUnsupported} unsupported file${otherUnsupported === 1 ? "" : "s"}`)
  }
  if (summary.errors.length > 0) {
    parts.push(`${summary.errors.length} failed`)
  }
  return parts.join(" · ")
}

export function ImportDialog() {
  const open = useAppStore(s => s.ui.importDialogOpen)
  const setOpen = useAppStore(s => s.ui.setImportDialogOpen)
  const projectId = useAppStore(s => s.catalog.projectId)
  const importOp = useAppStore(s =>
    s.status.operations.find(o => o.id.startsWith("import-") && o.state === "running")
  )

  const [files, setFiles] = useState<ScannedFile[]>([])
  const [includeSubfolders, setIncludeSubfolders] = useState(true)
  const [readSidecars, setReadSidecars] = useState(true)
  const [skipDuplicates, setSkipDuplicates] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [importing, setImporting] = useState(false)
  const [creatingProject, setCreatingProject] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) {
      setFiles([])
      setDragOver(false)
    }
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    // Grab entries synchronously — DataTransferItems go stale after an await.
    const entries: Array<FileSystemEntry | File> = []
    for (const item of Array.from(e.dataTransfer.items)) {
      if (item.kind !== "file") continue
      const entry = item.webkitGetAsEntry?.()
      if (entry) {
        entries.push(entry)
      } else {
        const file = item.getAsFile()
        if (file) entries.push(file)
      }
    }
    const collected: ScannedFile[] = []
    try {
      for (const entry of entries) {
        if (entry instanceof File) {
          if (IMPORTABLE_EXTENSIONS.has(fileExtension(entry.name)) || sidecarInfo(entry.name)) {
            collected.push({ file: entry, relativePath: entry.name })
          }
        } else {
          await walkEntry(entry, "", includeSubfolders, collected)
        }
      }
    } catch {
      toast({ type: "error", title: "Could not read some dropped items" })
    }
    // Pair dropped sidecars to their images (and drop the sidecar entries).
    const paired = readSidecars
      ? attachSidecars(collected)
      : collected.filter(f => IMPORTABLE_EXTENSIONS.has(fileExtension(f.file.name)))
    if (paired.length > 0) setFiles(prev => dedupeMerge(prev, paired))
  }

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files
    if (list && list.length > 0) {
      const scanned = toScannedFiles(Array.from(list)).filter(f =>
        IMPORTABLE_EXTENSIONS.has(fileExtension(f.file.name))
      )
      setFiles(prev => dedupeMerge(prev, scanned))
    }
    e.target.value = ""
  }

  const handlePickFolder = async () => {
    const handle = await pickDirectory("read")
    if (!handle) return
    try {
      const scanned = await scanDirectory(handle, includeSubfolders)
      if (scanned.length === 0) {
        toast({ type: "info", title: "No importable photos found in that folder" })
      } else {
        setFiles(prev => dedupeMerge(prev, scanned))
      }
    } catch {
      toast({ type: "error", title: "Could not read the selected folder" })
    }
  }

  const handleCreateProject = async () => {
    setCreatingProject(true)
    try {
      await createOpfsProject("My Photos")
      toast({ type: "success", title: 'Project "My Photos" created' })
    } catch (err) {
      toast({ type: "error", title: "Could not create project", description: (err as Error).message })
    } finally {
      setCreatingProject(false)
    }
  }

  const handleImport = async () => {
    if (files.length === 0 || !projectId) return
    setImporting(true)
    try {
      const summary = await importFiles(files, { skipDuplicates })
      toast({
        type: summary.errors.length > 0 ? "warning" : "success",
        title: `Imported ${summary.imported} photo${summary.imported === 1 ? "" : "s"}`,
        description: summaryDescription(summary) || undefined
      })
      setFiles([])
      setOpen(false)
    } catch (err) {
      toast({ type: "error", title: "Import failed", description: (err as Error).message })
    } finally {
      setImporting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-sm">Import Photos</DialogTitle>
          <DialogDescription className="text-xs">
            Add photos to your catalog from files or folders.
          </DialogDescription>
        </DialogHeader>

        {!projectId && (
          <div className="flex items-center justify-between gap-3 rounded-md border border-panel-border bg-surface-hover p-3">
            <p className="text-xs text-muted-foreground">No project is open. Create one to start importing.</p>
            <Button size="sm" onClick={handleCreateProject} disabled={creatingProject}>
              <FolderPlus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Create Project
            </Button>
          </div>
        )}

        <div
          role="button"
          tabIndex={0}
          aria-label="Drop photos or folders here, or press Enter to browse files"
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={e => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault()
              fileInputRef.current?.click()
            }
          }}
          onDragOver={e => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={cn(
            "flex cursor-pointer flex-col items-center gap-3 rounded-lg border-2 border-dashed border-panel-border p-10 text-center transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            dragOver && "border-selection bg-surface-hover"
          )}
        >
          <ImagePlus className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-foreground">Drag &amp; drop photos or folders here</p>
          <p className="text-xs text-muted-foreground">— or —</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={e => {
                e.stopPropagation()
                fileInputRef.current?.click()
              }}
            >
              <Upload className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Select from Computer
            </Button>
            {supportsFileSystemAccess() && (
              <Button
                size="sm"
                variant="secondary"
                onClick={e => {
                  e.stopPropagation()
                  void handlePickFolder()
                }}
              >
                <FolderOpen className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Select Folder…
              </Button>
            )}
          </div>
        </div>

        <input
          ref={fileInputRef}
          id="import-file-input"
          name="import-file-input"
          type="file"
          multiple
          accept={ACCEPT}
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={handleFileInput}
        />

        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Checkbox
              id="import-subfolders"
              checked={includeSubfolders}
              onCheckedChange={v => setIncludeSubfolders(v === true)}
            />
            <Label htmlFor="import-subfolders" className="cursor-pointer text-xs">
              Include subfolders
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="import-read-sidecars"
              checked={readSidecars}
              onCheckedChange={v => setReadSidecars(v === true)}
            />
            <Label htmlFor="import-read-sidecars" className="cursor-pointer text-xs">
              Read edits from .xmp / .lumen.json sidecars
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="import-skip-duplicates"
              checked={skipDuplicates}
              onCheckedChange={v => setSkipDuplicates(v === true)}
            />
            <Label htmlFor="import-skip-duplicates" className="cursor-pointer text-xs">
              Don&apos;t import suspected duplicates
            </Label>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          Supported: JPEG, PNG, WebP, TIFF, HEIC, AVIF, RAW (CR2/CR3, NEF, ARW, RAF, ORF, RW2, DNG…)
        </p>

        {files.length > 0 && !importing && (
          <div className="flex items-center justify-between rounded-md border border-panel-border bg-panel px-3 py-2">
            <p className="text-xs text-foreground">
              {files.length} photo{files.length === 1 ? "" : "s"} ready to import
            </p>
            <Button variant="ghost" size="sm" aria-label="Clear staged files" onClick={() => setFiles([])}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        )}

        {importOp && (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs text-muted-foreground">{importOp.label}</p>
            <Progress value={importOp.progress < 0 ? 0 : importOp.progress} />
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleImport} disabled={files.length === 0 || !projectId || importing}>
            {importing
              ? "Importing…"
              : files.length > 0
                ? `Import ${files.length} Photo${files.length === 1 ? "" : "s"}`
                : "Import"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
