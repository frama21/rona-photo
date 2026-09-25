/**
 * Import dialog (UID §14.2, PRD FR-CAT-002): drag & drop of files/folders,
 * file/folder pickers, duplicate skipping, and progress reporting.
 */
import { useRef, useState } from "react"
import { FolderOpen, FolderPlus, ImagePlus, Upload, X } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { attachSidecars, createOpfsProject, importFiles, toScannedFiles } from "@/shared/services/catalog"
import type { ImportSummary } from "@/shared/services/catalog"
import {
  fileExtension,
  pickDirectory,
  scanDirectory,
  sidecarInfo,
  supportsFileSystemAccess
} from "@/core/storage/helpers/filesystem-api.helper"
import type { ScannedFile } from "@/core/storage/types/filesystem-api.types"
import { IMPORTABLE_EXTENSIONS, MAX_DRAG_DROP_DEPTH, MAX_DRAG_DROP_ENTRIES } from "@/app/config/app.config"
import { InputLimitError } from "@/shared/services/input-limits.service"
import { cn } from "@/shared/helpers/cn.helper"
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
} from "@/shared/components/ui"
import { useT, type t as Translate } from "@/shared/i18n"
import { errorMessage } from "@/core/helpers/error-message.helper"

const ACCEPT = "image/*,.cr2,.cr3,.nef,.nrw,.arw,.raf,.orf,.rw2,.dng,.tif,.tiff,.heic,.heif"

// ---- Legacy webkit entry traversal (drag & drop of folders) --------------

/**
 * Reads every entry of a dropped directory (readEntries returns them in batches).
 * @param reader - The directory reader.
 * @returns All entries.
 */
function readAllEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    const all: FileSystemEntry[] = []
    /** Reads the next batch until the reader returns an empty one. */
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

/**
 * Depth ≤ MAX_DRAG_DROP_DEPTH, entries ≤ MAX_DRAG_DROP_ENTRIES (SRS-NFR-018): stop and report instead of hanging on a
 *  pathological or malicious drop (e.g. a deeply-nested symlink loop faked through the drag API).
 * @param entry - The dropped file or folder.
 * @param prefix - Relative path so far.
 * @param recursive - Whether to descend into subfolders.
 * @param out - Collects the files found.
 * @param depth - Current nesting depth.
 */
export async function walkEntry(
  entry: FileSystemEntry,
  prefix: string,
  recursive: boolean,
  out: ScannedFile[],
  depth = 0
): Promise<void> {
  if (out.length >= MAX_DRAG_DROP_ENTRIES) throw new InputLimitError("Too many files in this drop")
  if (depth > MAX_DRAG_DROP_DEPTH) throw new InputLimitError("This folder is nested too deeply")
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
      await walkEntry(child, `${prefix}${entry.name}/`, recursive, out, depth + 1)
    }
  }
}

/**
 * Appends newly added files, skipping ones already listed (same path and size).
 * @param prev - The files already listed.
 * @param next - The files just added.
 * @returns The merged list.
 */
function dedupeMerge(prev: ScannedFile[], next: ScannedFile[]): ScannedFile[] {
  const seen = new Set(prev.map(f => `${f.relativePath}:${f.file.size}`))
  return [...prev, ...next.filter(f => !seen.has(`${f.relativePath}:${f.file.size}`))]
}

/**
 * The toast description for an import result: duplicates, unsupported files and errors.
 * @param summary - The import summary.
 * @param t - The translate function.
 * @returns The description.
 */
function summaryDescription(summary: ImportSummary, t: typeof Translate): string {
  const parts: string[] = []
  if (summary.skippedDuplicates > 0) {
    parts.push(t("import.import-dialog.duplicates-skipped", { count: summary.skippedDuplicates }))
  }
  if (summary.rawCataloged > 0) {
    parts.push(t("import.import-dialog.raw-cataloged", { count: summary.rawCataloged }))
  }
  const otherUnsupported = summary.unsupported - summary.rawCataloged
  if (otherUnsupported > 0) {
    parts.push(t("import.import-dialog.unsupported-files", { count: otherUnsupported }))
  }
  if (summary.errors.length > 0) {
    parts.push(t("import.import-dialog.failed-count", { count: summary.errors.length }))
    // The first reason, so "1 failed" is not a dead end (a storage error, a corrupt file…)
    parts.push(summary.errors[0].message)
  }
  return parts.join(" · ")
}

export function ImportDialog() {
  const t = useT()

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

  /**
   * Opens or closes the dialog, clearing the file list when it closes.
   * @param next - Whether the dialog is open.
   */
  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) {
      setFiles([])
      setDragOver(false)
    }
  }

  /**
   * Adds dropped files and folders (walked with depth and count limits).
   * @param e - The drop event.
   */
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
      toast({ type: "error", title: t("import.import-dialog.could-not-read-some") })
    }
    // Pair dropped sidecars to their images (and drop the sidecar entries).
    const paired = readSidecars
      ? attachSidecars(collected)
      : collected.filter(f => IMPORTABLE_EXTENSIONS.has(fileExtension(f.file.name)))
    if (paired.length > 0) setFiles(prev => dedupeMerge(prev, paired))
  }

  /**
   * Adds the files picked in the file input.
   * @param e - The input change event.
   */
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

  /** Adds every image in a picked folder. */
  const handlePickFolder = async () => {
    const handle = await pickDirectory("read")
    if (!handle) return
    try {
      const scanned = await scanDirectory(handle, includeSubfolders)
      if (scanned.length === 0) {
        toast({ type: "info", title: t("import.import-dialog.no-importable-photos-found") })
      } else {
        setFiles(prev => dedupeMerge(prev, scanned))
      }
    } catch {
      toast({ type: "error", title: t("import.import-dialog.could-not-read-the") })
    }
  }

  /** Creates a browser-storage project so files can be imported without one open. */
  const handleCreateProject = async () => {
    setCreatingProject(true)
    try {
      await createOpfsProject("My Photos")
      toast({ type: "success", title: t("import.import-dialog.project-my-photos-created") })
    } catch (err) {
      toast({
        type: "error",
        title: t("common.could-not-create"),
        description: errorMessage(err)
      })
    } finally {
      setCreatingProject(false)
    }
  }

  /** Imports the listed files and reports the result. */
  const handleImport = async () => {
    if (files.length === 0 || !projectId) return
    setImporting(true)
    try {
      // The checkbox is read here, not when files are staged, so it also governs the picker and folder routes
      // and can be flipped at any time before Import (SRS-FTR-004).
      const queue = readSidecars ? files : files.map(({ file, relativePath }) => ({ file, relativePath }))
      const summary = await importFiles(queue, { skipDuplicates })
      toast({
        type: summary.errors.length > 0 ? "warning" : "success",
        title: t("import.import-dialog.imported-photos", { count: summary.imported }),
        description: summaryDescription(summary, t) || undefined
      })
      setFiles([])
      setOpen(false)
    } catch (err) {
      toast({ type: "error", title: t("import.import-dialog.import-failed"), description: errorMessage(err) })
    } finally {
      setImporting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-sm">{t("common.import-photos")}</DialogTitle>
          <DialogDescription className="text-xs">{t("import.import-dialog.add-photos-to-your")}</DialogDescription>
        </DialogHeader>

        {!projectId && (
          <div className="flex items-center justify-between gap-3 rounded-md border border-panel-border bg-surface-hover p-3">
            <p className="text-xs text-muted-foreground">{t("import.import-dialog.no-project-is-open")}</p>
            <Button size="sm" onClick={handleCreateProject} disabled={creatingProject}>
              <FolderPlus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {t("import.import-dialog.create-project")}
            </Button>
          </div>
        )}

        {/* A drop target, not a control: the buttons inside open the pickers (no nested interactive role). */}
        <div
          role="group"
          aria-label={t("import.import-dialog.drop-photos-or-folders")}
          onDragOver={e => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={cn(
            "flex flex-col items-center gap-3 rounded-lg border-2 border-dashed border-panel-border p-10 text-center transition-colors",
            dragOver && "border-selection bg-surface-hover"
          )}
        >
          <ImagePlus className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-foreground">{t("import.import-dialog.drag-drop-photos-or")}</p>
          <p className="text-xs text-muted-foreground">{t("import.import-dialog.or")}</p>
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
              {t("import.import-dialog.select-from-computer")}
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
                {t("import.import-dialog.select-folder")}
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
              {t("import.import-dialog.include-subfolders")}
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="import-read-sidecars"
              checked={readSidecars}
              onCheckedChange={v => setReadSidecars(v === true)}
            />
            <Label htmlFor="import-read-sidecars" className="cursor-pointer text-xs">
              {t("import.import-dialog.read-edits-from-xmp")}
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="import-skip-duplicates"
              checked={skipDuplicates}
              onCheckedChange={v => setSkipDuplicates(v === true)}
            />
            <Label htmlFor="import-skip-duplicates" className="cursor-pointer text-xs">
              {t("import.import-dialog.don-t-import-suspected")}
            </Label>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">{t("import.import-dialog.supported-jpeg-png-webp")}</p>

        {files.length > 0 && !importing && (
          <div className="flex items-center justify-between rounded-md border border-panel-border bg-panel px-3 py-2">
            <p className="text-xs text-foreground">{t("import.import-dialog.ready", { count: files.length })}</p>
            <Button
              variant="ghost"
              size="sm"
              aria-label={t("import.import-dialog.clear-staged-files")}
              onClick={() => setFiles([])}
            >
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
            {t("common.cancel")}
          </Button>
          <Button size="sm" onClick={handleImport} disabled={files.length === 0 || !projectId || importing}>
            {importing
              ? t("import.import-dialog.importing")
              : files.length > 0
                ? t("import.import-dialog.import-count", { count: files.length })
                : t("import.import-dialog.import")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
