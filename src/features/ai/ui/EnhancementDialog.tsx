/**
 * Enhancement dialog (FR-AI-004/005): pick ONE AI op — denoise or
 * super-resolution — preview the source, choose duplicate or replace, and bake
 * it into a best-effort .DNG. Store-driven so a single mounted instance serves
 * both Library (multi-select batch) and Develop (single photo). RAW-only:
 * non-RAW targets are skipped and the count reflects only the RAW photos.
 */
import { isSlowDevice } from "@shared/lib/device"
import { useEffect, useMemo, useState } from "react"
import { Sparkles, Wand2, ScanSearch } from "lucide-react"
import type { ImageRecord } from "@engine/domain/image-record"
import { useThumbnail } from "@features/catalog"
import { useAppStore } from "@shared/store"
import { registerOperationCancel, unregisterOperationCancel } from "@shared/lib/operation-cancel"
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  Slider,
  ToggleGroup,
  ToggleGroupItem,
  toast
} from "@shared/ui"
import { cn } from "@shared/lib/cn"
import { enhanceImages, type EnhanceMode, type EnhanceOption } from "../api/enhance-image"
import { t, useT } from "@shared/i18n"
import { errorMessage } from "@shared/lib/error-message"

type OptionType = "denoise" | "superres"

/**
 * Runs a batch enhancement in the background (the dialog closes first, so the
 * user keeps editing). Progress + a ✕ to cancel live in the status bar.
 * @param rawTargets - The RAW photos to enhance.
 * @param option - Denoise strength or super-resolution scale.
 * @param mode - Add new photos or replace the originals.
 */
async function executeEnhancement(
  rawTargets: ImageRecord[],
  option: EnhanceOption,
  mode: EnhanceMode
): Promise<void> {
  const status = useAppStore.getState().status
  const opId = `enhance-batch-${Date.now()}`
  const controller = new AbortController()
  const n = rawTargets.length
  status.startOperation(opId, `Enhancing ${n} photo${n === 1 ? "" : "s"}…`)
  registerOperationCancel(opId, () => controller.abort())
  status.markCancellable(opId)

  try {
    const result = await enhanceImages(rawTargets, option, mode, {
      signal: controller.signal,
      onProgress: (frac, name) =>
        status.updateOperation(opId, Math.round(frac * 100), name ? `Enhancing ${name}…` : undefined)
    })

    if (result.modelMissing) {
      status.failOperation(opId, "model not installed")
      toast({
        type: "error",
        title: t("ai.enhancement-dialog.ai-model-not-installed"),
        description: t("ai.enhancement-dialog.add-model", { model: result.modelName ?? "" })
      })
      return
    }

    status.completeOperation(opId)
    const done = result.succeeded.length
    if (done > 0) {
      const catalog = useAppStore.getState().catalog
      catalog.selectImage(result.succeeded[0])
      if (done === 1 && useAppStore.getState().ui.view === "develop") {
        useAppStore.getState().editor.openInEditor(result.succeeded[0])
      }
    }
    if (result.cancelled) {
      toast({
        type: "info",
        title: t("ai.enhancement-dialog.enhancement-cancelled"),
        description: done > 0 ? `${done} done before cancelling.` : undefined
      })
    } else {
      toast({
        type: result.failed > 0 ? "info" : "success",
        title: done === 1 ? "Enhancement complete" : `Enhanced ${done} photo${done === 1 ? "" : "s"}`,
        description: result.failed > 0 ? `${result.failed} failed` : undefined
      })
    }
  } catch (err) {
    status.failOperation(opId, errorMessage(err))
    toast({
      type: "error",
      title: t("ai.enhancement-dialog.enhancement-failed"),
      description: errorMessage(err)
    })
  } finally {
    unregisterOperationCancel(opId)
  }
}

/**
 * Whether a model file is served.
 * @param name - The model name.
 * @returns True when it is.
 */
async function probeModel(name: string): Promise<boolean> {
  try {
    const res = await fetch(`/models/${name}.onnx`, { method: "HEAD" })
    return res.ok
  } catch {
    return false
  }
}

function SourcePreview({ image, caption }: { image: ImageRecord; caption: string }) {
  const url = useThumbnail(image, "md")
  return (
    <figure className="w-32 shrink-0">
      <div className="aspect-square overflow-hidden rounded-md border border-panel-border bg-image-bg">
        {url ? (
          <img src={url} alt={image.fileName} className="h-full w-full object-cover" draggable={false} />
        ) : null}
      </div>
      <figcaption className="mt-1.5 text-center text-xs text-muted-foreground">{caption}</figcaption>
    </figure>
  )
}

function OptionCard({
  selected,
  icon,
  title,
  desc,
  note,
  onSelect
}: {
  selected: boolean
  icon: React.ReactNode
  title: string
  desc: string
  note?: string
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected
          ? "border-selection bg-selection/10 ring-1 ring-selection"
          : "border-panel-border hover:bg-surface-hover"
      )}
    >
      <span className="flex items-center gap-2 text-sm font-medium text-foreground">
        {icon}
        {title}
      </span>
      <span className="text-xs text-muted-foreground">{desc}</span>
      {note ? <span className="text-xs italic text-status-warning">{note}</span> : null}
    </button>
  )
}

export function EnhancementDialog() {
  const t = useT()

  const open = useAppStore(s => s.ui.enhanceDialogOpen)
  const closeDialog = useAppStore(s => s.ui.closeEnhanceDialog)
  const targetIds = useAppStore(s => s.ui.enhanceTargetIds)
  const images = useAppStore(s => s.catalog.images)

  const [selected, setSelected] = useState<OptionType | null>(null)
  const [strength, setStrength] = useState(50)
  const [scale, setScale] = useState<2 | 4>(2)
  const [mode, setMode] = useState<EnhanceMode>("duplicate")
  const [models, setModels] = useState({ denoise: true, superres: true })

  // The RAW photos this run acts on (non-RAW are skipped, not processed).
  const targets = useMemo(() => {
    const idSet = new Set(targetIds)
    return images.filter(i => idSet.has(i.id))
  }, [targetIds, images])
  const rawTargets = useMemo(() => targets.filter(t => t.isRaw), [targets])
  const rawCount = rawTargets.length
  const skipped = targets.length - rawCount
  const previewImage = rawTargets[0] ?? null

  useEffect(() => {
    if (!open) return
    setSelected(null)
    setStrength(50)
    setScale(2)
    setMode("duplicate")
    let cancelled = false
    void Promise.all([probeModel("denoise"), probeModel("superres-x4")]).then(([denoise, superres]) => {
      if (!cancelled) setModels({ denoise, superres })
    })
    return () => {
      cancelled = true
    }
  }, [open])

  const selectedModelMissing =
    (selected === "denoise" && !models.denoise) || (selected === "superres" && !models.superres)

  // Fire the batch in the background and close immediately — progress + cancel
  // move to the status bar so the user can keep editing (and denoise is slow).
  /** Starts the chosen enhancement on the selected RAW photos and closes the dialog. */
  const run = () => {
    if (!selected || rawCount === 0) return
    const option: EnhanceOption =
      selected === "denoise" ? { type: "denoise", strength } : { type: "superres", scale }
    const targets = rawTargets
    const runMode = mode
    closeDialog()
    void executeEnhancement(targets, option, runMode)
  }

  const countLabel =
    rawCount === 0
      ? "No RAW photos selected"
      : `${rawCount} RAW photo${rawCount === 1 ? "" : "s"} will be enhanced`

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next) closeDialog()
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" aria-hidden="true" />
            {t("ai.enhancement-dialog.enhancement")}
          </DialogTitle>
          <DialogDescription>{t("ai.enhancement-dialog.bake-one-ai-enhancement")}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          {/* How many photos this run affects (RAW only) */}
          <div className="flex items-center gap-2 rounded-md border border-panel-border bg-panel/60 px-3 py-2 text-xs">
            <span className="font-medium text-foreground">{countLabel}</span>
            {skipped > 0 ? (
              <span className="text-muted-foreground">
                · {t("ai.enhancement-dialog.skipped", { count: skipped })}
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <OptionCard
              selected={selected === "denoise"}
              icon={<Wand2 className="size-4" aria-hidden="true" />}
              title={t("ai.enhancement-dialog.ai-denoise")}
              desc="Remove sensor noise while keeping detail."
              note={models.denoise ? undefined : "model not installed"}
              onSelect={() => setSelected("denoise")}
            />
            <OptionCard
              selected={selected === "superres"}
              icon={<ScanSearch className="size-4" aria-hidden="true" />}
              title={t("ai.enhancement-dialog.ai-super-resolution")}
              desc="Upscale resolution and recover detail."
              note={models.superres ? undefined : "model not installed"}
              onSelect={() => setSelected("superres")}
            />
          </div>

          {selected && previewImage ? (
            <div className="flex items-start gap-4 rounded-lg border border-panel-border bg-panel/60 p-3">
              <SourcePreview
                image={previewImage}
                caption={
                  (selected === "denoise" ? `Denoise · ${strength}%` : `Super-Resolution · ${scale}×`) +
                  (rawCount > 1 ? " · first of " + rawCount : "")
                }
              />
              <div className="min-w-0 flex-1 space-y-3">
                {selected === "denoise" ? (
                  <div>
                    <div className="flex items-center justify-between">
                      <Label htmlFor="enhance-strength" className="text-xs">
                        {t("ai.enhancement-dialog.strength")}
                      </Label>
                      <span className="text-xs tabular-nums text-muted-foreground">{strength}%</span>
                    </div>
                    <Slider
                      id="enhance-strength"
                      aria-label={t("ai.enhancement-dialog.denoise-strength")}
                      className="mt-2"
                      min={0}
                      max={100}
                      step={1}
                      value={[strength]}
                      onValueChange={([v]) => setStrength(v)}
                    />
                  </div>
                ) : (
                  <div>
                    <Label className="text-xs">{t("common.scale")}</Label>
                    <ToggleGroup
                      type="single"
                      value={String(scale)}
                      onValueChange={v => v && setScale(v === "4" ? 4 : 2)}
                      className="mt-2 justify-start"
                    >
                      <ToggleGroupItem value="2" className="px-4 text-xs">
                        2×
                      </ToggleGroupItem>
                      <ToggleGroupItem value="4" className="px-4 text-xs">
                        4×
                      </ToggleGroupItem>
                    </ToggleGroup>
                  </div>
                )}
                <p className="text-xs leading-snug text-muted-foreground">
                  {t("ai.enhancement-dialog.applied-to-the-raw")}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">{t("ai.enhancement-dialog.select-an-enhancement-to")}</p>
          )}

          <div>
            <Label className="text-xs">{t("ai.enhancement-dialog.output")}</Label>
            <ToggleGroup
              type="single"
              value={mode}
              onValueChange={v => v && setMode(v as EnhanceMode)}
              className="mt-2 justify-start"
            >
              <ToggleGroupItem value="duplicate" className="px-4 text-xs">
                {t("ai.enhancement-dialog.duplicate")}
              </ToggleGroupItem>
              <ToggleGroupItem value="replace" className="px-4 text-xs">
                {t("ai.enhancement-dialog.replace")}
              </ToggleGroupItem>
            </ToggleGroup>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {mode === "duplicate"
                ? rawCount > 1
                  ? t("ai.enhancement-dialog.duplicate-many")
                  : t("ai.enhancement-dialog.duplicate-one")
                : rawCount > 1
                  ? t("ai.enhancement-dialog.replace-many")
                  : t("ai.enhancement-dialog.replace-one")}
            </p>
          </div>
        </div>

        {isSlowDevice() && (
          <p className="text-xs text-muted-foreground">{t("ai.enhancement-dialog.this-device-may-take")}</p>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={closeDialog}>
            {t("common.cancel")}
          </Button>
          <Button onClick={run} disabled={!selected || selectedModelMissing || rawCount === 0}>
            {rawCount > 1
              ? t("ai.enhancement-dialog.run-many", { count: rawCount })
              : t("ai.enhancement-dialog.run")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
