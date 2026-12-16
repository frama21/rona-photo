import type { PanelKey } from "@/core/entities/edit-settings"
import * as React from "react"
import type { Preset } from "@/core/entities/preset"

export const DEFAULT_SAVE_PANELS: PanelKey[] = ["light", "color", "colorGrading", "hsl", "effects", "detail"]

/** Lets a hovered/focused PresetRow ask the panel to render its live preview. */
export const PreviewHoverContext = React.createContext<(preset: Preset | null) => void>(() => {})
