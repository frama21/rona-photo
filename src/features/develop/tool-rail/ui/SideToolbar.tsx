/** Develop left tool rail (UID §7.2) — desktop only, 48px wide. */
import type { LucideIcon } from "lucide-react"
import { Bandage, Circle, Eye, EyeOff, Crop as CropIcon, MousePointer2, Paintbrush, Stamp } from "lucide-react"
import { useAppStore, type ToolType } from "@shared/store"
import { Kbd, Separator, Toggle, Tooltip, TooltipContent, TooltipTrigger } from "@shared/ui"
import { useRovingFocus } from "@shared/a11y"

/** Selects a mask tool, reusing/creating a mask of that kind when sensible. */
function activateMaskTool(kind: "brush" | "linear" | "radial"): void {
  const { editor } = useAppStore.getState()
  const active = editor.masks.find(m => m.id === editor.activeMaskId)
  if (active?.kind === kind) {
    editor.setActiveTool(kind)
    return
  }
  const existing = [...editor.masks].reverse().find(m => m.kind === kind)
  if (existing) {
    editor.setActiveMask(existing.id)
    editor.setActiveTool(kind)
  } else if (kind === "brush") {
    // addMask sets both the active mask and the active tool
    editor.addMask("brush")
  } else {
    // linear/radial masks are created by the first drag in the viewer
    editor.setActiveMask(null)
    editor.setActiveTool(kind)
  }
}

interface ToolButtonProps {
  icon: LucideIcon
  label: string
  kbd?: string
  pressed: boolean
  onActivate: () => void
  onDeactivate?: () => void
}

function ToolButton({ icon: Icon, label, kbd, pressed, onActivate, onDeactivate }: ToolButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Toggle
            data-roving-item=""
            aria-label={label}
            pressed={pressed}
            onPressedChange={on => {
              if (on) onActivate()
              else onDeactivate?.()
            }}
            className="h-9 w-9 p-0"
          >
            <Icon aria-hidden="true" />
          </Toggle>
        }
      />
      <TooltipContent side="right" className="flex items-center gap-1.5">
        {label}
        {kbd ? <Kbd>{kbd}</Kbd> : null}
      </TooltipContent>
    </Tooltip>
  )
}

/** A 4-line gradient glyph for the linear mask tool. */
function LinearGradientIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <line x1="4" y1="5" x2="20" y2="5" />
      <line x1="4" y1="10" x2="20" y2="10" opacity="0.7" />
      <line x1="4" y1="15" x2="20" y2="15" opacity="0.45" />
      <line x1="4" y1="20" x2="20" y2="20" opacity="0.2" />
    </svg>
  )
}

export function SideToolbar() {
  const activeTool = useAppStore(s => s.editor.activeTool)
  const beforeAfter = useAppStore(s => s.editor.beforeAfter)
  const showMaskOverlay = useAppStore(s => s.editor.showMaskOverlay)

  const setTool = (tool: ToolType) => useAppStore.getState().editor.setActiveTool(tool)
  const deselect = () => setTool("none")

  const roving = useRovingFocus<HTMLDivElement>({ orientation: "vertical" })

  return (
    <div
      role="toolbar"
      aria-label="Tools"
      aria-orientation="vertical"
      {...roving}
      className="hidden w-12 shrink-0 flex-col items-center gap-1 border-r border-panel-border bg-toolbar py-2 md:flex"
    >
      <ToolButton
        icon={MousePointer2}
        label="Hand / Select"
        pressed={activeTool === "none"}
        onActivate={deselect}
      />
      <ToolButton
        icon={CropIcon}
        label="Crop & Straighten"
        kbd="R"
        pressed={activeTool === "crop"}
        onActivate={() => setTool("crop")}
        onDeactivate={deselect}
      />
      <Separator className="my-1 w-8" />
      <ToolButton
        icon={Bandage}
        label="Heal"
        kbd="Q"
        pressed={activeTool === "heal"}
        onActivate={() => setTool("heal")}
        onDeactivate={deselect}
      />
      <ToolButton
        icon={Stamp}
        label="Clone"
        pressed={activeTool === "clone"}
        onActivate={() => setTool("clone")}
        onDeactivate={deselect}
      />
      <Separator className="my-1 w-8" />
      <ToolButton
        icon={Paintbrush}
        label="Brush Mask"
        kbd="K"
        pressed={activeTool === "brush"}
        onActivate={() => activateMaskTool("brush")}
        onDeactivate={deselect}
      />
      <Tooltip>
        <TooltipTrigger
          render={
            <Toggle
              data-roving-item=""
              aria-label="Linear Gradient Mask"
              pressed={activeTool === "linear"}
              onPressedChange={on => (on ? activateMaskTool("linear") : deselect())}
              className="h-9 w-9 p-0"
            >
              <LinearGradientIcon />
            </Toggle>
          }
        />
        <TooltipContent side="right" className="flex items-center gap-1.5">
          Linear Gradient Mask
          <Kbd>M</Kbd>
        </TooltipContent>
      </Tooltip>
      <ToolButton
        icon={Circle}
        label="Radial Gradient Mask"
        kbd="⇧M"
        pressed={activeTool === "radial"}
        onActivate={() => activateMaskTool("radial")}
        onDeactivate={deselect}
      />

      <div className="mt-auto flex flex-col items-center gap-1">
        <Separator className="my-1 w-8" />
        <Tooltip>
          <TooltipTrigger
            render={
              <Toggle
                data-roving-item=""
                aria-label="Before / After"
                pressed={beforeAfter}
                onPressedChange={on => useAppStore.getState().editor.setBeforeAfter(on)}
                className="h-9 w-9 p-0"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <line x1="12" y1="4" x2="12" y2="20" />
                  <path d="M7 9v6" opacity="0.5" />
                </svg>
              </Toggle>
            }
          />
          <TooltipContent side="right" className="flex items-center gap-1.5">
            Before / After
            <Kbd>\</Kbd>
          </TooltipContent>
        </Tooltip>
        <ToolButton
          icon={showMaskOverlay ? Eye : EyeOff}
          label="Show Mask Overlay"
          pressed={showMaskOverlay}
          onActivate={() => useAppStore.getState().editor.setShowMaskOverlay(true)}
          onDeactivate={() => useAppStore.getState().editor.setShowMaskOverlay(false)}
        />
      </div>
    </div>
  )
}
