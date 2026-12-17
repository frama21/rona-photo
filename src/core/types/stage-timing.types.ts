/** One timed stage of an import (dev builds only). */
export interface StageSample {
  file: string
  stage: string
  ms: number
}

/** What a dev build does with each timing and mark. */
export interface StageProbe {
  sample: (sample: StageSample) => void
  mark: (name: string) => void
}
