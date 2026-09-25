/** Numeric position, size and direction of the gradient masks (SRS-CTL-012): the keyboard/number twin of the gizmo. */
import { useAppStore } from "@/app/stores"
import type { LinearMask, RadialMask } from "@/shared/entities/masks"
import { linearFields, radialFields, setLinearField, setRadialField } from "@/shared/entities/masks"
import { announce } from "@/shared/components/a11y"
import { Label, NumberField } from "@/shared/components/ui"
import { useT, type MessageKey } from "@/shared/i18n"
import { useEditorStore } from "../../../../stores/editor.store"

/**
 * Width / height of the photo being edited (the gradient's x and y are normalised, so they differ in length).
 * @returns The aspect ratio, 1 when unknown.
 */
function useImageAspect(): number {
  const editingId = useEditorStore(s => s.editingImageId)
  const rotate90 = useEditorStore(s => s.editSettings.geometry.rotate90)
  return useAppStore(s => {
    const id = editingId ?? s.catalog.activeImageId
    const img = id ? s.catalog.images.find(i => i.id === id) : undefined
    if (!img || img.dimensions.width === 0 || img.dimensions.height === 0) return 1.5
    const turned = rotate90 % 180 !== 0
    return turned ? img.dimensions.height / img.dimensions.width : img.dimensions.width / img.dimensions.height
  })
}

interface FieldSpec {
  key: string
  labelKey: MessageKey
  value: number
  min: number
  max: number
  decimals: number
  unit: string
  set: (v: number) => void
}

export function MaskGeometryFields({ mask }: { mask: LinearMask | RadialMask }) {
  const t = useT()
  const aspect = useImageAspect()
  const { updateMask, commitHistory } = useEditorStore.getState()

  const fields: FieldSpec[] =
    mask.kind === "linear"
      ? (() => {
          const f = linearFields(mask, aspect)
          /**
           * A change handler for one linear-gradient field.
           * @param field - The field.
           * @returns The handler.
           */
          const apply = (field: "x" | "y" | "angle" | "length") => (v: number) => {
            const current = useEditorStore.getState().masks.find(m => m.id === mask.id)
            if (current?.kind === "linear") updateMask(mask.id, setLinearField(current, field, v, aspect))
          }
          return [
            {
              key: "x",
              labelKey: "masking.geometry.x",
              value: f.x,
              min: 0,
              max: 100,
              decimals: 1,
              unit: "%",
              set: apply("x")
            },
            {
              key: "y",
              labelKey: "masking.geometry.y",
              value: f.y,
              min: 0,
              max: 100,
              decimals: 1,
              unit: "%",
              set: apply("y")
            },
            {
              key: "angle",
              labelKey: "masking.geometry.direction",
              value: f.angle,
              min: -180,
              max: 180,
              decimals: 1,
              unit: "°",
              set: apply("angle")
            },
            {
              key: "length",
              labelKey: "masking.geometry.feather",
              value: f.length,
              min: 0.1,
              max: 300,
              decimals: 1,
              unit: "%",
              set: apply("length")
            }
          ]
        })()
      : (() => {
          const f = radialFields(mask)
          /**
           * A change handler for one radial field.
           * @param field - The field.
           * @returns The handler.
           */
          const apply = (field: "x" | "y" | "rx" | "ry") => (v: number) =>
            updateMask(mask.id, setRadialField(field, v))
          return [
            {
              key: "x",
              labelKey: "masking.geometry.x",
              value: f.x,
              min: 0,
              max: 100,
              decimals: 1,
              unit: "%",
              set: apply("x")
            },
            {
              key: "y",
              labelKey: "masking.geometry.y",
              value: f.y,
              min: 0,
              max: 100,
              decimals: 1,
              unit: "%",
              set: apply("y")
            },
            {
              key: "rx",
              labelKey: "masking.geometry.radius-x",
              value: f.rx,
              min: 0.5,
              max: 100,
              decimals: 1,
              unit: "%",
              set: apply("rx")
            },
            {
              key: "ry",
              labelKey: "masking.geometry.radius-y",
              value: f.ry,
              min: 0.5,
              max: 100,
              decimals: 1,
              unit: "%",
              set: apply("ry")
            }
          ]
        })()

  return (
    <fieldset className="grid grid-cols-2 gap-x-3 gap-y-1">
      <legend className="sr-only">{t("masking.geometry.legend")}</legend>
      {fields.map(f => (
        <div key={f.key} className="flex items-center justify-between gap-1.5">
          <Label htmlFor={`mask-${mask.id}-${f.key}`} className="text-xs text-muted-foreground">
            {t(f.labelKey)}
          </Label>
          <NumberField
            id={`mask-${mask.id}-${f.key}`}
            aria-label={t("common.label-with-unit", { label: t(f.labelKey), unit: f.unit })}
            className="w-16"
            min={f.min}
            max={f.max}
            step={f.decimals ? 0.1 : 1}
            decimals={f.decimals}
            value={f.value}
            onValueChange={f.set}
            onValueCommit={v => {
              f.set(v)
              commitHistory(`Mask ${f.key} ${v}`)
              announce(`${t(f.labelKey)} ${v}${f.unit}`)
            }}
          />
        </div>
      ))}
    </fieldset>
  )
}
