/** The Cache Storage that holds the one copy of each model. */
export const MODEL_CACHE = "rona-models"

/** Where earlier releases left copies: their own cache above, and the service worker's. */
export const OLD_MODEL_CACHES = [MODEL_CACHE, "rona-ai-assets"]
