import { useRef } from "react"
import { FolderOpen, ImagePlus, Upload } from "lucide-react"
import { attachSidecars, toScannedFiles } from "@/shared/services/catalog"
import {
  fileExtension,
  pickDirectory,
  scanDirectory,
  sidecarInfo,
  supportsFileSystemAccess
} from "@/core/storage/helpers/filesystem-api.helper"
import type { ScannedFile } from "@/core/storage/types/filesystem-api.types"
import { IMPORTABLE_EXTENSIONS } from "@/app/config/app.config"
import { cn } from "@/shared/helpers/cn.helper"
import { Button, toast } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { ACCEPT } from "../constants/import.constant"
import { walkEntry } from "../helpers/import.helper"
import { useImportStore } from "../stores/import.store"

/** The drop target plus the file and folder pickers; everything found is staged in the import store. */
export function DropZone() {
  const t = useT()
  const dragOver = useImportStore(s => s.dragOver)
  const fileInputRef = useRef<HTMLInputElement>(null)

  /**
   * Adds dropped files and folders (walked with depth and count limits).
   * @param e - The drop event.
   */
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    const store = useImportStore.getState()
    store.setDragOver(false)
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
          await walkEntry(entry, "", store.includeSubfolders, collected)
        }
      }
    } catch {
      toast({ type: "error", title: t("import.import-dialog.could-not-read-some") })
    }
    // Pair dropped sidecars to their images (and drop the sidecar entries).
    const paired = useImportStore.getState().readSidecars
      ? attachSidecars(collected)
      : collected.filter(f => IMPORTABLE_EXTENSIONS.has(fileExtension(f.file.name)))
    if (paired.length > 0) useImportStore.getState().addFiles(paired)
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
      useImportStore.getState().addFiles(scanned)
    }
    e.target.value = ""
  }

  /** Adds every image in a picked folder. */
  const handlePickFolder = async () => {
    const handle = await pickDirectory("read")
    if (!handle) return
    try {
      const scanned = await scanDirectory(handle, useImportStore.getState().includeSubfolders)
      if (scanned.length === 0) {
        toast({ type: "info", title: t("import.import-dialog.no-importable-photos-found") })
      } else {
        useImportStore.getState().addFiles(scanned)
      }
    } catch {
      toast({ type: "error", title: t("import.import-dialog.could-not-read-the") })
    }
  }

  return (
    <>
      {/* A drop target, not a control: the buttons inside open the pickers (no nested interactive role). */}
      <div
        role="group"
        aria-label={t("import.import-dialog.drop-photos-or-folders")}
        onDragOver={e => {
          e.preventDefault()
          useImportStore.getState().setDragOver(true)
        }}
        onDragLeave={() => useImportStore.getState().setDragOver(false)}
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
    </>
  )
}
