import { PARAM_ORDER } from "@/modules/develop/components/ai-enhance/constants/auto-enhance-cnn.constant"

export type ParamName = (typeof PARAM_ORDER)[number]

export type ParamSpec =
  { kind: "symmetric"; scale: number } | { kind: "piecewise"; neutral: number; down: number; up: number }
