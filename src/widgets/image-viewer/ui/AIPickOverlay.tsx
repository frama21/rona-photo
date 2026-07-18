/**
 * AI mask picking overlay (PRD FR-AI-002): after choosing Select Subject /
 * Sky / Background the user clicks the region they want, and the click point
 * decides which subject or area the mask keeps.
 */
import { useCallback, useEffect, useState } from "react"
import { Loader2, Sparkles } from "lucide-react"
import { useAppStore } from "@app/store"
import type { AIPickKind } from "@app/store"
import { cn } from "@shared/lib/cn"
import { toast } from "@shared/ui"

const PROMPTS: Record<AIPickKind, string> = {
  subject: "Click the subject you want to mask",
  sky: "Click a spot in the sky (or any region to select)",
  background: "Click the subject — everything else becomes the mask"
}

export interface AIPickOverlayProps {
  /** Pointer → full-image normalized coords (shared with the other overlays). */
  toImage: (clientX: number, clientY: number) => { x: number; y: number }
}

export function AIPickOverlay({ toImage }: AIPickOverlayProps) {
  const mode = useAppStore(s => s.editor.aiPickMode)
  const setAiPickMode = useAppStore(s => s.editor.setAiPickMode)
  const [busy, setBusy] = useState(false)

  // Escape cancels picking.
  useEffect(() => {
    if (!mode) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAiPickMode(null)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [mode, setAiPickMode])

  const run = useCallback(
    async (point: { x: number; y: number }, kind: AIPickKind) => {
      const state = useAppStore.getState()
      const record = state.catalog.images.find(i => i.id === state.editor.editingImageId)
      if (!record) return
      setBusy(true)
      try {
        const [{ loadEditBitmap }, ai] = await Promise.all([
          import("@features/image-processing"),
          import("@features/masking")
        ])
        const bitmap = await loadEditBitmap(record)
        if (!bitmap) throw new Error("Could not load image preview")
        const count = useAppStore.getState().editor.masks.length
        const generated =
          kind === "sky"
            ? await ai.generateSkyMask(bitmap, count, point)
            : await ai.generateSubjectMask(bitmap, count, kind === "background", point)
        useAppStore.getState().editor.addMaskObject(generated.mask)
        toast({
          type: "success",
          title: `${generated.mask.name.split(": ")[1] ?? "AI mask"} created`,
          description: "Adjust its sliders to apply local edits."
        })
        setAiPickMode(null)
      } catch (err) {
        toast({ type: "error", title: "AI mask failed", description: (err as Error).message })
      } finally {
        setBusy(false)
      }
    },
    [setAiPickMode]
  )

  if (!mode) return null

  return (
    <>
      <button
        type="button"
        aria-label={PROMPTS[mode]}
        disabled={busy}
        className={cn(
          "absolute inset-0 z-20 focus-visible:outline-none",
          busy ? "cursor-progress" : "cursor-crosshair"
        )}
        onClick={e => {
          if (busy) return
          void run(toImage(e.clientX, e.clientY), mode)
        }}
      />
      <div className="pointer-events-none absolute inset-x-0 top-3 z-30 flex justify-center">
        <div className="flex items-center gap-2 rounded-full border border-panel-border bg-toolbar/90 px-3 py-1.5 text-xs shadow-lg backdrop-blur">
          {busy ? (
            <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles aria-hidden className="h-3.5 w-3.5 text-status-info" />
          )}
          <span>{busy ? "Analyzing…" : PROMPTS[mode]}</span>
          {!busy && <span className="text-muted-foreground">· Esc to cancel</span>}
        </div>
      </div>
    </>
  )
}
