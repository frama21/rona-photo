/**
 * Mobile Detail ▸ AI (UID §8.2): the Enhancement dialog's two operations for the photo being edited, laid out so they
 * need no explanation — pick a card, set its one option, choose where the result goes, tap the button that says what
 * will happen. RAW-only: any other photo gets a plain explanation instead of controls that could not work.
 */

import { useEffect, useState } from "react"
import { Loader2, ScanSearch, Sparkles, Wand2 } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helper"
import { Button, CHIP_CLASS, Slider, SliderField } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import type { EnhanceMode, EnhanceOption } from "@/shared/services/enhance/types/enhance-image.types"
import { executeEnhancement, probeModel } from "../../../../../shared/services/enhance/helpers/enhance-run.helper"
import { useEditorStore } from "../../../stores/editor.store"
import type { Choice } from "@/modules/develop/components/ai-enhance/types/ai-enhance-section.types"

function ChoiceCard(
  props: Readonly<{
    selected: boolean
    disabled: boolean
    icon: React.ReactNode
    title: string
    desc: string
    onSelect: () => void
  }>
): React.JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={props.selected}
      disabled={props.disabled}
      onClick={props.onSelect}
      className={cn(
        "flex min-w-0 flex-1 flex-col gap-1 rounded-lg border p-2.5 text-left transition-[border-color,background-color,scale] duration-(--dur-base) ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[.98] disabled:opacity-50",
        props.selected ? "border-accent bg-accent/10" : "border-panel-border bg-surface-hover/40"
      )}
    >
      <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
        {props.icon}
        {props.title}
      </span>
      <span className="text-xs leading-snug text-muted-foreground">{props.desc}</span>
    </button>
  )
}

export function AiEnhanceSection(): React.JSX.Element | null {
  const t = useT()
  const id = useEditorStore(s => s.editingImageId)
  const image = useAppStore(s => {
    return id ? s.catalog.images.find(i => i.id === id) : undefined
  })
  const running = useAppStore(s =>
    s.status.operations.some(op => op.id.startsWith("enhance-batch") && op.state === "running")
  )
  const [choice, setChoice] = useState<Choice | null>(null)
  const [strength, setStrength] = useState(50)
  const [scale, setScale] = useState<2 | 4>(2)
  const [mode, setMode] = useState<EnhanceMode>("duplicate")
  const [models, setModels] = useState({ denoise: true, superres: true })

  useEffect(() => {
    let cancelled = false
    void Promise.all([probeModel("denoise"), probeModel("superres-x4")]).then(([denoise, superres]) => {
      if (!cancelled) setModels({ denoise, superres })
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (!image) return null

  if (!image.isRaw) {
    return (
      <div className="animate-sub-in flex gap-2.5 rounded-lg border border-panel-border bg-surface-hover/40 p-3">
        <Sparkles className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div>
          <p className="text-xs font-medium text-foreground">{t("ai.enhance-panel.raw-only-title")}</p>
          <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{t("ai.enhance-panel.raw-only")}</p>
        </div>
      </div>
    )
  }

  let runLabel = t("ai.enhance-panel.pick")
  if (running) runLabel = t("ai.enhance-panel.running")
  else if (choice === "denoise") runLabel = t("ai.enhance-panel.run-denoise")
  else if (choice) runLabel = t("ai.enhance-panel.run-superres", { scale })

  /** Starts the chosen enhancement for this photo in the background. */
  const run = (): void => {
    if (!choice) return
    const option: EnhanceOption =
      choice === "denoise" ? { type: "denoise", strength } : { type: "superres", scale }
    void executeEnhancement([image], option, mode)
  }

  return (
    <div>
      <div className="flex gap-2">
        <ChoiceCard
          selected={choice === "denoise"}
          disabled={!models.denoise || running}
          icon={<Wand2 className="size-3.5" aria-hidden="true" />}
          title={t("ai.enhancement-dialog.ai-denoise")}
          desc={models.denoise ? t("ai.enhance-panel.denoise-desc") : t("ai.enhance-panel.model-missing")}
          onSelect={() => setChoice("denoise")}
        />
        <ChoiceCard
          selected={choice === "superres"}
          disabled={!models.superres || running}
          icon={<ScanSearch className="size-3.5" aria-hidden="true" />}
          title={t("ai.enhancement-dialog.ai-super-resolution")}
          desc={models.superres ? t("ai.enhance-panel.superres-desc") : t("ai.enhance-panel.model-missing")}
          onSelect={() => setChoice("superres")}
        />
      </div>

      {choice && (
        <div key={choice} className="animate-sub-in mt-2">
          {choice === "denoise" ? (
            <SliderField
              label={t("ai.enhancement-dialog.strength")}
              value={<span className="text-xs tabular-nums text-muted-foreground">{strength}%</span>}
            >
              <Slider
                aria-label={t("ai.enhancement-dialog.denoise-strength")}
                min={0}
                max={100}
                step={1}
                value={[strength]}
                onValueChange={([v]) => setStrength(v)}
              />
            </SliderField>
          ) : (
            <fieldset aria-label={t("common.scale")} className="min-w-0 flex items-center gap-1">
              {([2, 4] as const).map(s => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={scale === s}
                  data-active={scale === s ? "" : undefined}
                  className={cn(CHIP_CLASS, "min-w-14 active:scale-95")}
                  onClick={() => setScale(s)}
                >
                  {s}×
                </button>
              ))}
            </fieldset>
          )}

          <fieldset aria-label={t("ai.enhance-panel.save-as")} className="min-w-0 mt-2 flex items-center gap-1">
            <span className="mr-1 text-xs text-muted-foreground">{t("ai.enhance-panel.save-as")}</span>
            {(
              [
                ["duplicate", t("ai.enhance-panel.new-copy")],
                ["replace", t("ai.enhance-panel.replace-original")]
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                data-active={mode === value ? "" : undefined}
                className={cn(CHIP_CLASS, "active:scale-95")}
                onClick={() => setMode(value)}
              >
                {label}
              </button>
            ))}
          </fieldset>
          <p className="mt-1 text-xs text-muted-foreground">
            {mode === "duplicate"
              ? t("ai.enhancement-dialog.duplicate-one")
              : t("ai.enhancement-dialog.replace-one")}
          </p>
        </div>
      )}

      <Button
        className="mt-2.5 w-full transition-transform active:scale-[.98]"
        disabled={!choice || running}
        onClick={run}
      >
        {running ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <Sparkles className="size-4" aria-hidden="true" />
        )}
        {runLabel}
      </Button>
    </div>
  )
}
