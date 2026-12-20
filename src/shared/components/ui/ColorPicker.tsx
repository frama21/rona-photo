import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react"
import { AlertCircle, Pipette } from "lucide-react"
import {
  hexToHsv,
  hsvToHex,
  isHexColor,
  parseHex,
  PICKER_FALLBACK_COLOR,
  type HexColor,
  type Hsv
} from "@/core/entities/label-color"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import { Button } from "./Button"
import { FOCUS_RING, THUMB_CLASS } from "./constants"
import { areaKey, dragHandlers, fromHex, hexInvalid, hueKey, percent } from "./helpers"
import type { ColorPickerProps, EyeDropperCtor } from "./types"

/**
 * The custom colour picker (design-system/components/ColorPicker): a saturation and brightness area, a hue slider, a
 * preview chip (start colour on the left, current on the right), a hex field and, where the browser has one, an
 * eyedropper. Controlled by its owner; it has no popover of its own (the owner places the card). The result is always
 * canonical `#rrggbb`.
 * @param props - The name, the colour and the callbacks.
 * @param props.label - The picker's accessible name.
 * @param props.value - The current colour (the first one read is the start colour).
 * @param props.onChange - Live preview while dragging or typing.
 * @param props.onCommit - Once per action; save from here.
 * @param props.onCancel - Escape.
 * @returns The picker card.
 */
export function ColorPicker({ label, value, onChange, onCommit, onCancel }: Readonly<ColorPickerProps>) {
  const t = useT()
  const initial = isHexColor(value) ? value : PICKER_FALLBACK_COLOR
  const [start] = useState(initial)
  const [hsv, setHsv] = useState(() => hexToHsv(initial))
  const [seen, setSeen] = useState(initial)
  // What is being typed; null = show the current hex.
  const [text, setText] = useState<string | null>(null)
  const [tried, setTried] = useState(false)
  const [canPipette] = useState(() => "EyeDropper" in window)
  const root = useRef<HTMLDivElement>(null)
  const cur = useRef(hsv)
  const dirty = useRef(false)
  const errId = useId()
  const hex = hsvToHex(hsv)

  // The owner changed `value` from outside: follow it.
  if (initial !== seen) {
    setSeen(initial)
    if (initial !== hex) setHsv(fromHex(initial, hsv.h))
  }
  useEffect(() => {
    cur.current = hsv
  })
  // Escape anywhere in the card goes to the owner (a listener, not a JSX handler: the card is a group, not a control).
  useEffect(() => {
    const el = root.current
    if (!el || !onCancel) return
    /**
     * Hands Escape to the owner.
     * @param e - The key event.
     */
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.preventDefault()
      onCancel()
    }
    el.addEventListener("keydown", onKey)
    return () => el.removeEventListener("keydown", onKey)
  }, [onCancel])

  /**
   * Moves to a colour and previews it when the hex changed.
   * @param next - The new colour.
   */
  const apply = (next: Hsv) => {
    const was = hsvToHex(cur.current)
    cur.current = next
    setHsv(next)
    const now = hsvToHex(next)
    if (now !== was) onChange?.(now)
  }
  /**
   * Applies a colour from the pointer, the keys or the eyedropper; the field shows the current hex again.
   * @param next - The new colour.
   */
  const change = (next: Hsv) => {
    setText(null)
    apply(next)
  }
  /**
   * Ends an action: the owner saves this colour (once per action).
   * @param h - The colour to save; the current one by default.
   */
  const commit = (h: HexColor = hsvToHex(cur.current)) => {
    dirty.current = false
    onCommit(h)
  }
  const area = dragHandlers(
    (x, y) => change({ ...cur.current, s: x, v: 1 - y }),
    () => commit()
  )
  const rail = dragHandlers(
    x => change({ ...cur.current, h: x * 360 }),
    () => commit()
  )

  /**
   * Keys on the saturation and brightness area.
   * @param e - The key event.
   */
  const onAreaKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const r = areaKey(e.key, e.shiftKey, cur.current.s, cur.current.v)
    if (!r) return
    e.preventDefault()
    if (r === "commit") commit()
    else {
      dirty.current = true
      change({ ...cur.current, ...r.next })
    }
  }
  /**
   * Keys on the hue slider.
   * @param e - The key event.
   */
  const onHueKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const r = hueKey(e.key, e.shiftKey, cur.current.h)
    if (!r) return
    e.preventDefault()
    if (r === "commit") commit()
    else {
      dirty.current = true
      change({ ...cur.current, h: r.next })
    }
  }

  /**
   * Text typed in the hex field: kept as typed, and previewed once it is a colour.
   * @param s - The field's text.
   */
  const typed = (s: string) => {
    setText(s)
    setTried(false)
    const p = parseHex(s)
    if (p) apply(fromHex(p, cur.current.h))
  }
  const invalid = hexInvalid(text, tried)

  /**
   * Picks a colour from the screen and saves it; a cancelled pick changes nothing.
   */
  const pipette = async () => {
    try {
      const r = await new (window as unknown as { EyeDropper: EyeDropperCtor }).EyeDropper().open()
      const p = parseHex(r.sRGBHex)
      if (!p) return
      change(fromHex(p, cur.current.h))
      commit(p)
    } catch {
      // The user cancelled the eyedropper: nothing changes.
    }
  }
  /**
   * Takes the start colour back and saves it.
   */
  const back = () => {
    change(fromHex(start, cur.current.h))
    commit(start)
  }
  /**
   * Focus left a slider: saves what the keyboard changed.
   */
  const onBlur = () => {
    if (dirty.current) commit()
  }

  return (
    <div
      ref={root}
      role="group"
      aria-label={label}
      style={{ "--cp-hue": hsvToHex({ h: hsv.h, s: 1, v: 1 }) } as React.CSSProperties}
      className="box-border flex w-58 flex-col gap-3 rounded-md border border-border bg-surface-2 p-3 text-foreground [--cp-ctl:32px] [--cp-hue-hit:20px] [--cp-thumb:16px] pointer-coarse:[--cp-ctl:44px] pointer-coarse:[--cp-hue-hit:44px] pointer-coarse:[--cp-thumb:24px]"
    >
      <div
        role="slider"
        tabIndex={0}
        aria-label={t("ui.color-picker.area")}
        aria-roledescription={t("ui.color-picker.area-role")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent(hsv.s)}
        aria-valuetext={t("ui.color-picker.area-value", {
          saturation: percent(hsv.s),
          brightness: percent(hsv.v)
        })}
        onKeyDown={onAreaKey}
        onBlur={onBlur}
        {...area}
        className={cn(
          "relative h-33 cursor-crosshair touch-none select-none rounded-sm bg-[linear-gradient(to_top,var(--picker-black),transparent),linear-gradient(to_right,var(--picker-white),var(--cp-hue))] shadow-[inset_0_0_0_1px_var(--border)] outline-none",
          FOCUS_RING
        )}
      >
        <span
          className={THUMB_CLASS}
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hex }}
        />
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label={t("ui.color-picker.hue")}
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        aria-valuetext={t("ui.color-picker.hue-value", { degrees: Math.round(hsv.h) })}
        onKeyDown={onHueKey}
        onBlur={onBlur}
        {...rail}
        className="group relative h-(--cp-hue-hit) cursor-pointer touch-none select-none outline-none"
      >
        <span
          className={cn(
            "pointer-events-none absolute inset-x-0 top-1/2 -mt-1.5 h-3 rounded-md bg-(image:--picker-hue-rail) shadow-[inset_0_0_0_1px_var(--border)]",
            "group-focus-visible:shadow-[0_0_0_2px_var(--focus-inner),0_0_0_4px_var(--focus-outer)]"
          )}
        />
        <span
          className={cn(THUMB_CLASS, "top-1/2")}
          style={{ left: `${(hsv.h / 360) * 100}%`, background: hsvToHex({ h: hsv.h, s: 1, v: 1 }) }}
        />
      </div>
      <div>
        <div className="flex items-center gap-2">
          <span
            role="group"
            aria-label={t("ui.color-picker.chip", { start, current: hex })}
            className="relative grid h-(--cp-ctl) w-[calc(var(--cp-ctl)*1.25)] flex-none grid-cols-2 overflow-hidden rounded-sm after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_0_0_0_1px_var(--border-strong)] after:content-['']"
          >
            <button
              type="button"
              style={{ background: start }}
              aria-label={t("ui.color-picker.restore", { start })}
              aria-disabled={start === hex}
              onClick={() => {
                if (start !== hex) back()
              }}
              className="cursor-pointer border-0 p-0 outline-none aria-disabled:cursor-default focus-visible:shadow-[inset_0_0_0_2px_var(--focus-outer),inset_0_0_0_4px_var(--focus-inner)]"
            />
            <span style={{ background: hex }} />
          </span>
          <input
            value={text ?? hex}
            aria-label={t("ui.color-picker.hex")}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? errId : undefined}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            placeholder={t("ui.color-picker.hex-placeholder")}
            onChange={e => typed(e.target.value)}
            onKeyDown={e => {
              if (e.key !== "Enter") return
              e.preventDefault()
              const p = parseHex(text ?? hex)
              if (!p) return setTried(true)
              setText(null)
              commit(p)
            }}
            onBlur={() => {
              setText(null)
              setTried(false)
            }}
            className={cn(
              "box-border h-(--cp-ctl) min-w-0 flex-1 rounded-none border-0 border-b border-border-strong bg-transparent px-1 font-mono text-[13px] leading-[18px] text-foreground outline-none placeholder:text-fg-muted focus-visible:rounded-xs",
              FOCUS_RING,
              invalid && "border-b-2 border-danger"
            )}
          />
          {canPipette && (
            <Button
              icon={<Pipette aria-hidden className="size-4" />}
              label={t("ui.color-picker.eyedropper")}
              variant="text"
              size="small"
              onClick={pipette}
            />
          )}
        </div>
        <div aria-live="polite">
          {invalid && (
            <span id={errId} className="mt-1 flex items-center gap-1 text-xs text-danger">
              <AlertCircle aria-hidden className="size-3.5" />
              {t("ui.color-picker.invalid-hex")}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
