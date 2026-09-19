import * as React from "react"
import { Circle, Image as ImageIcon, MoveVertical, Paintbrush, Plus, Sparkles } from "lucide-react"
import { useAppStore } from "@shared/store"
import { MAX_MASKS_PER_IMAGE } from "@shared/config/constants"
import {
  Badge,
  Button,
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
} from "@shared/ui"
import { MaskCard } from "./MaskCard"

/** Masking panel widget (no props). */
export function MaskingPanel(): React.JSX.Element {
  const masks = useAppStore(s => s.editor.masks)
  const showMaskOverlay = useAppStore(s => s.editor.showMaskOverlay)
  const addMask = useAppStore(s => s.editor.addMask)
  const clearMasks = useAppStore(s => s.editor.clearMasks)
  const setShowMaskOverlay = useAppStore(s => s.editor.setShowMaskOverlay)

  const atCapacity = masks.length >= MAX_MASKS_PER_IMAGE
  const [aiBusy, setAiBusy] = React.useState(false)

  /**
   * AI masks are fully automatic (PRD FR-AI-002): PicoDet-S detects a person
   * and U²-Net segments that region (or the whole photo, if none is found) —
   * no click on the photo is needed. Progress shows in the status bar via
   * generateSubjectMask's own startOperation/completeOperation.
   */
  const runAIMask = React.useCallback(async (kind: "subject" | "background") => {
    const state = useAppStore.getState()
    const record = state.catalog.images.find(i => i.id === state.editor.editingImageId)
    if (!record) return
    setAiBusy(true)
    try {
      const [{ loadEditBitmap }, ai] = await Promise.all([
        import("@features/image-processing"),
        import("@features/masking")
      ])
      const bitmap = await loadEditBitmap(record)
      if (!bitmap) throw new Error("Could not load image preview")
      const count = useAppStore.getState().editor.masks.length
      const generated = await ai.generateSubjectMask(bitmap, count, kind === "background")
      useAppStore.getState().editor.addMaskObject(generated.mask)
      toast({
        type: "success",
        title: `${generated.mask.name.split(": ")[1] ?? "AI mask"} created`,
        description: "Adjust its sliders to apply local edits."
      })
    } catch (err) {
      toast({ type: "error", title: "AI mask failed", description: (err as Error).message })
    } finally {
      setAiBusy(false)
    }
  }, [])

  return (
    <div className="flex flex-col gap-2 p-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="w-full gap-1.5 text-xs" disabled={atCapacity}>
            <Plus aria-hidden="true" />
            Create Mask
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuItem onSelect={() => addMask("brush")}>
            <Paintbrush className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
            Brush
            <DropdownMenuShortcut>K</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => addMask("linear")}>
            <MoveVertical className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
            Linear Gradient
            <DropdownMenuShortcut>M</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => addMask("radial")}>
            <Circle className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
            Radial Gradient
            <DropdownMenuShortcut>Shift+M</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-[10px] font-normal uppercase tracking-wider text-muted-foreground">
            AI Masks — on-device
          </DropdownMenuLabel>
          <DropdownMenuItem
            onSelect={() => void runAIMask("subject")}
            disabled={aiBusy}
            title="Detects and segments the main subject automatically"
          >
            <Sparkles className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
            Select Subject
            <Badge variant="secondary" className="ml-auto text-[10px]">
              AI
            </Badge>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => void runAIMask("background")}
            disabled={aiBusy}
            title="Inverse of the detected subject"
          >
            <ImageIcon className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
            Select Background
            <Badge variant="secondary" className="ml-auto text-[10px]">
              AI
            </Badge>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {masks.length === 0 ? (
        <p className="px-1 py-2 text-xs text-muted-foreground">
          No masks yet. Create one to apply local adjustments.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {masks.map((mask, index) => (
            <MaskCard key={mask.id} mask={mask} index={index} />
          ))}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-panel-border pt-2">
        <div className="flex items-center gap-2">
          <Switch id="mask-overlay-switch" checked={showMaskOverlay} onCheckedChange={setShowMaskOverlay} />
          <Label htmlFor="mask-overlay-switch" className="text-xs">
            Show overlay
          </Label>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 px-1.5 text-xs text-status-error hover:text-status-error"
          disabled={masks.length === 0}
          onClick={() => {
            if (window.confirm("Remove all masks from this image?")) {
              clearMasks()
            }
          }}
        >
          Clear All Masks
        </Button>
      </div>
    </div>
  )
}
