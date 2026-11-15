import { useAppStore } from "@/app/stores"
import { Dialog, DialogContent, DialogHeader, DialogTitle, Label, Switch } from "@/shared/components/ui"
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
  const showHistogram = useAppStore(s => s.ui.mobileHistogram)
  const setShowHistogram = useAppStore(s => s.ui.setMobileHistogram)
  if (!image) return null
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("common.info")}</DialogTitle>
        </DialogHeader>
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="mobile-histogram" className="text-sm">
            {t("develop.mobile-info.show-histogram")}
          </Label>
          <Switch id="mobile-histogram" checked={showHistogram} onCheckedChange={setShowHistogram} />
        </div>
        <HistogramWidget />
        <PhotoInfo image={image} />
      </DialogContent>
    </Dialog>
  )
}
