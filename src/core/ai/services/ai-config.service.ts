import type { AiConfig } from "@/core/ai/types"

/** What the app set; empty until `configureAi` runs. */
export const aiConfig: Partial<AiConfig> = {}

/**
 * Tells the AI where its files are. Call it before the first model loads.
 * @param config - The settings to change.
 */
export function configureAi(config: Partial<AiConfig>): void {
  Object.assign(aiConfig, config)
}
