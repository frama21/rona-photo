import { useRef } from "react"
import { FolderOpen, ImagePlus, Upload } from "lucide-react"
import { attachSidecars, toScannedFiles } from "@/shared/services/catalog"
import {
  fileExtension,
  pickDirectory,
  scanDirectory,
  supportsFileSystemAccess
} from "@/core/storage/helpers/filesystem-api.helpers"
import type { ScannedFile } from "@/core/storage/types/filesystem-api.types"
import { IMPORTABLE_EXTENSIONS } from "@/app/config/app.config"
import { cn } from "@/shared/helpers/cn.helpers"
import { Button, toast } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { ACCEPT } from "../constants/import.constants"
import { collectDropped, droppedEntries } from "@/shared/services/dropped-files.service"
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
    const entries = droppedEntries(e.dataTransfer.items)
    const collected: ScannedFile[] = []
    try {
      await collectDropped(entries, store.includeSubfolders, collected)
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
      <div // NOSONAR: a drop target, not a form group; <fieldset> would add its own border/padding
        role="group"
        aria-label={t("import.import-dialog.drop-photos-or-folders")}
        onDragOver={e => {
          e.preventDefault()
          useImportStore.getState().setDragOver(true)
        }}
        onDragLeave={() => useImportStore.getState().setDragOver(false)}
        onDrop={handleDrop}
        className={cn(
          // Touch devices cannot drag files in: no dashed drop box or "drag & drop" copy there, just the two pickers.
          "flex flex-col items-center gap-3 text-center transition-colors pointer-fine:rounded-lg pointer-fine:border-2 pointer-fine:border-dashed pointer-fine:border-panel-border pointer-fine:p-10",
          dragOver && "pointer-fine:border-selection pointer-fine:bg-surface-hover"
        )}
      >
        <ImagePlus className="hidden h-8 w-8 text-muted-foreground pointer-fine:block" aria-hidden="true" />
        <p className="hidden text-sm text-foreground pointer-fine:block">
          {t("import.import-dialog.drag-drop-photos-or")}
        </p>
        <p className="hidden text-xs text-muted-foreground pointer-fine:block">{t("import.import-dialog.or")}</p>
        <div className="grid w-full max-w-md grid-cols-2 gap-2 has-[>:only-child]:grid-cols-1">
          <Button
            variant="tonal"
            size="small"
            className="min-w-0"
            onClick={e => {
              e.stopPropagation()
              fileInputRef.current?.click()
            }}
          >
            <Upload className="mr-1.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate pointer-coarse:hidden">
              {t("import.import-dialog.select-from-computer")}
            </span>
            <span className="hidden min-w-0 truncate pointer-coarse:inline">
              {t("import.import-dialog.select-from-device")}
            </span>
          </Button>
          {supportsFileSystemAccess() && (
            <Button
              variant="tonal"
              size="small"
              className="min-w-0"
              onClick={e => {
                e.stopPropagation()
                void handlePickFolder()
              }}
            >
              <FolderOpen className="mr-1.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 truncate">{t("import.import-dialog.select-folder")}</span>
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
