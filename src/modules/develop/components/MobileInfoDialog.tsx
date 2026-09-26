import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEditingImage } from "../hooks/use-editing-image.hook"
import { useDevelopUiStore } from "../stores/develop-ui.store"
import { HistogramWidget } from "./histogram"
import { PhotoInfo } from "./photo-info"

/** Mobile only: the navbar "i" button opens the photo's EXIF info and histogram (UID §8.2). */
export function MobileInfoDialog() {
  const t = useT()
  const image = useEditingImage()
  const open = useDevelopUiStore(s => s.mobilePhotoInfoOpen)
  const setOpen = useDevelopUiStore(s => s.setMobilePhotoInfoOpen)
  if (!image) return null
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("common.info")}</DialogTitle>
        </DialogHeader>
        <HistogramWidget />
        <PhotoInfo image={image} />
      </DialogContent>
    </Dialog>
  )
}
