import manifest from "@/core/ai/model-manifest.data.json"
import type { ModelEntry } from "@/core/ai/types"

export const MODEL_MANIFEST = manifest.models as Record<string, ModelEntry>
