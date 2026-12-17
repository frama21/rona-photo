/** The 8-bit renderings of matched PV2 RAWs in their camera look (ADR-0032), one per photo, keyed by the match. */

import type { LinearImage } from "@/core/color/types"
import type { PhotoMatch } from "@/core/entities/edit-settings"
import { closeBitmap } from "./bitmap-hold.service"
import { renderDisplayBitmap } from "./display-render.service"
import type { MatchedBitmap } from "@/core/render/types"

export class MatchedBitmaps {
  private readonly entries = new Map<string, MatchedBitmap>()

  /**
   * A photo's rendering in a camera look: the cached one, else a new one replacing the photo's previous one.
   * @param imageId - The photo id.
   * @param linear - The photo's linear source.
   * @param match - Its camera look.
   * @returns The cache entry.
   */
  entry(imageId: string, linear: LinearImage, match: PhotoMatch): MatchedBitmap {
    const key = JSON.stringify(match)
    let entry = this.entries.get(imageId)
    if (entry?.key !== key) {
      this.drop(imageId)
      entry = { key, bitmap: renderDisplayBitmap(linear, match) }
      this.entries.set(imageId, entry)
    }
    return entry
  }

  /**
   * Whether an entry is still the photo's cached one (else its bitmap was closed).
   * @param imageId - The photo id.
   * @param entry - The entry.
   * @returns True while it is cached.
   */
  holds(imageId: string, entry: MatchedBitmap): boolean {
    return this.entries.get(imageId) === entry
  }

  /**
   * The photos with a rendering.
   * @returns Their ids.
   */
  keys(): IterableIterator<string> {
    return this.entries.keys()
  }

  /**
   * Closes and forgets a photo's rendering.
   * @param imageId - The photo id.
   */
  drop(imageId: string): void {
    void this.entries
      .get(imageId)
      ?.bitmap.then(closeBitmap)
      .catch(() => undefined)
    this.entries.delete(imageId)
  }
}
