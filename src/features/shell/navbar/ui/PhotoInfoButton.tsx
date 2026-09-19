import { useState } from "react"
import { Info } from "lucide-react"
import { useAppStore } from "@shared/store"
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  IconTooltip
} from "@shared/ui"
import { PhotoInfo } from "@features/metadata"

/**
 * Info button (Develop only) → a modal with the full metadata of the photo
 * being edited: file, camera/exposure EXIF, and catalog state. Develop has no
 * metadata panel (that's Library), so this is where a photographer checks the
 * shot's details without leaving the edit.
 */
export function PhotoInfoButton(): React.JSX.Element | null {
  const [open, setOpen] = useState(false)
  const image = useAppStore(s => {
    const id = s.editor.editingImageId
    return id ? (s.catalog.images.find(i => i.id === id) ?? null) : null
  })
  if (!image) return null

  return (
    <>
      <IconTooltip label="Photo information">
        <Button variant="ghost" size="icon" aria-label="Photo information" onClick={() => setOpen(true)}>
          <Info />
        </Button>
      </IconTooltip>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="truncate pr-6">{image.fileName}</DialogTitle>
            <DialogDescription>Complete metadata for the photo currently open in Develop.</DialogDescription>
          </DialogHeader>
          <div className="max-h-[65vh] overflow-y-auto">
            <PhotoInfo image={image} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
