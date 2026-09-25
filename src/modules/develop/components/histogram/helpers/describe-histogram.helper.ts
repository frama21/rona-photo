import type { HistogramSummary } from "@/core/render/helpers/histogram.helper"
import type { t as Translate } from "@/shared/i18n"

/**
 * The histogram as a sentence for screen readers (SRS-CTL-010), in the active language.
 * @param s - The histogram summary.
 * @param t - The translate function.
 * @returns The sentence.
 */
export function describeHistogram(s: HistogramSummary, t: typeof Translate): string {
  return [
    s.dominant ? t(`develop.histogram-summary.mostly-${s.dominant}`) : t("develop.histogram-summary.no-data"),
    t(s.clippedShadows ? "develop.histogram-summary.shadows-clipped" : "develop.histogram-summary.shadows-ok"),
    t(
      s.clippedHighlights
        ? "develop.histogram-summary.highlights-clipped"
        : "develop.histogram-summary.highlights-ok"
    )
  ].join("; ")
}
