import { type ParamMeta, LIGHT_PARAMS, COLOR_PARAMS } from "@/shared/entities/edit-settings/index"

/** Lightroom's Auto scope: every Light slider plus Vibrance and Saturation — never white balance or other panels. */
export const AUTO_PARAMS: Record<string, ParamMeta> = {
  ...LIGHT_PARAMS,
  vibrance: COLOR_PARAMS.vibrance,
  saturation: COLOR_PARAMS.saturation
}

/** How long Auto waits for the model (first run also downloads it) before settling for the heuristic alone. */
export const CNN_TIMEOUT_MS = 4000
