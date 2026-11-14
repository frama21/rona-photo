import * as React from "react"
import { Circle, Image as ImageIcon, MoveVertical, Paintbrush, Plus, ScanSearch } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { MAX_MASKS_PER_IMAGE } from "@/app/config/app.config"
import {
  Badge,
  Button,
  confirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
  Label,
  Switch,
  toast
} from "@/shared/components/ui"
import { MaskCard } from "./MaskCard"
import { useT } from "@/shared/i18n"
import { errorMessage } from "@/core/helpers/error-message.helper"
import { useEditorStore } from "../../../../stores/editor.store"

/** Masking panel widget (no props). */
export function MaskingPanel({ compact = false }: { compact?: boolean } = {}): React.JSX.Element {
  const t = useT()

  const masks = useEditorStore(s => s.masks)
  const showMaskOverlay = useEditorStore(s => s.showMaskOverlay)
  const addMask = useEditorStore(s => s.addMask)
  const clearMasks = useEditorStore(s => s.clearMasks)
  const setShowMaskOverlay = useEditorStore(s => s.setShowMaskOverlay)

  const atCapacity = masks.length >= MAX_MASKS_PER_IMAGE
  const [aiBusy, setAiBusy] = React.useState(false)

  /**
   * AI masks are fully automatic (PRD FR-AI-002): PicoDet-S detects a person
   * and U²-Net segments that region (or the whole photo, if none is found) —
   * no click on the photo is needed. Progress shows in the status bar via
   * generateSubjectMask's own startOperation/completeOperation.
   */
  const runAIMask = React.useCallback(
    async (kind: "subject" | "background") => {
      const state = useAppStore.getState()
      const record = state.catalog.images.find(i => i.id === useEditorStore.getState().editingImageId)
      if (!record) return
      setAiBusy(true)
      try {
        const [{ loadEditBitmap }, ai] = await Promise.all([
          import("@/shared/services/catalog"),
          import("../../services/ai-mask.service")
        ])
        const bitmap = await loadEditBitmap(record)
        if (!bitmap) throw new Error("Could not load image preview")
        const count = useEditorStore.getState().masks.length
        const generated = await ai.generateSubjectMask(bitmap, count, kind === "background")
        useEditorStore.getState().addMaskObject(generated.mask)
        toast({
          type: "success",
          title: t("masking.masking-panel.mask-created", {
            name: generated.mask.name.split(": ")[1] ?? "AI mask"
          }),
          description: t("masking.masking-panel.adjust-its-sliders-to")
        })
      } catch (err) {
        toast({
          type: "error",
          title: t("masking.masking-panel.ai-mask-failed"),
          description: errorMessage(err)
        })
      } finally {
        setAiBusy(false)
      }
    },
    [t]
  )

  return (
    <div className={compact ? "flex flex-col gap-1.5 p-0.5" : "flex flex-col gap-2 p-2"}>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outlined" size="small" className="w-full gap-1.5 text-xs" disabled={atCapacity}>
              <Plus aria-hidden="true" />
              {t("masking.masking-panel.create-mask")}
            </Button>
          }
        />
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuItem onSelect={() => addMask("brush")}>
            <Paintbrush className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
            {t("masking.masking-panel.brush")}
            <DropdownMenuShortcut>K</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => addMask("linear")}>
            <MoveVertical className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
            {t("masking.masking-panel.linear-gradient")}
            <DropdownMenuShortcut>M</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => addMask("radial")}>
            <Circle className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
            {t("masking.masking-panel.radial-gradient")}
            <DropdownMenuShortcut>{t("masking.masking-panel.shift-m")}</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
            {t("masking.masking-panel.ai-masks-on-device")}
          </DropdownMenuLabel>
          <DropdownMenuItem
            onSelect={() => void runAIMask("subject")}
            disabled={aiBusy}
            title={t("masking.masking-panel.detects-and-segments-the")}
          >
            <ScanSearch className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
            {t("masking.masking-panel.select-subject")}
            <Badge variant="secondary" className="ml-auto text-xs">
              {t("masking.masking-panel.ai")}
            </Badge>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => void runAIMask("background")}
            disabled={aiBusy}
            title={t("masking.masking-panel.inverse-of-the-detected")}
          >
            <ImageIcon className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
            {t("masking.masking-panel.select-background")}
            <Badge variant="secondary" className="ml-auto text-xs">
              {t("masking.masking-panel.ai")}
            </Badge>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {masks.length === 0 ? (
        <p className="px-1 py-2 text-xs text-muted-foreground">{t("masking.masking-panel.no-masks-yet-create")}</p>
      ) : (
        <div className={compact ? "flex flex-col gap-1" : "flex flex-col gap-2"}>
          {masks.map((mask, index) => (
            <MaskCard key={mask.id} mask={mask} index={index} compact={compact} />
          ))}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-panel-border pt-2">
        <div className="flex items-center gap-2">
          <Switch id="mask-overlay-switch" checked={showMaskOverlay} onCheckedChange={setShowMaskOverlay} />
          <Label htmlFor="mask-overlay-switch" className="text-xs">
            {t("masking.masking-panel.show-overlay")}
          </Label>
        </div>
        <Button
          variant="text"
          size="small"
          className="h-6 px-1.5 text-xs text-status-error hover:text-status-error"
          disabled={masks.length === 0}
          onClick={() => {
            void confirmDialog({
              title: t("masking.masking-panel.confirm-clear"),
              confirmLabel: t("common.clear"),
              destructive: true
            }).then(ok => ok && clearMasks())
          }}
        >
          {t("masking.masking-panel.clear-all-masks")}
        </Button>
      </div>
    </div>
  )
}
