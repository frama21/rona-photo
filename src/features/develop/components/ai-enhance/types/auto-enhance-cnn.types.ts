import { PARAM_ORDER } from "@/features/develop/components/ai-enhance/constants/auto-enhance-cnn.constants"

export type ParamName = (typeof PARAM_ORDER)[number]

export type ParamSpec =
  { kind: "symmetric"; scale: number } | { kind: "piecewise"; neutral: number; down: number; up: number }
