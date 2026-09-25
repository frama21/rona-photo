/**
 * Upgrade rehearsal (SRS-DAT-010, TC-113): every compat-corpus project opens in v1.3.0 (frozen
 * hydrate), then v2 (live migrate + hydrate), then v1.3.0 again (frozen hydrate on the migrated
 * db, with the new field dropped) — and the user-visible data must be identical across all three
 * hops. `compat.test.ts`'s "rollback guarantee" test already proves this for one corpus item at
 * the schema level (dropping `schemaVersion` recovers the exact v1 db); this file runs the same
 * three-hop shape over the whole corpus and only checks what a user would actually notice.
 */
import { describe, it, expect } from "vitest"
import { hydrateEditSettings as liveSettings } from "@/shared/entities/edit-settings"
import { migrateProjectDB, CURRENT_SCHEMA } from "@/shared/entities/project-db"
import { hydrateEditSettings as frozenSettings } from "./frozen"
import * as C from "./corpus"

interface Img {
  rating?: number
  colorLabel?: string
  keywords?: string[]
  editSettings: unknown
}
interface Db {
  images: Img[]
}

/** What a user sees for one photo — schema plumbing (schemaVersion, field order) doesn't count. */
function userVisible(img: Img, hydrate: (s: unknown) => unknown) {
  return {
    rating: img.rating,
    colorLabel: img.colorLabel,
    keywords: img.keywords,
    editSettings: hydrate(img.editSettings)
  }
}

function rehearse(label: string, db: Db) {
  it(`${label}: v1.3.0 -> v2 -> v1.3.0 round-trips user-visible data`, () => {
    // Hop 1: opened in v1.3.0. The corpus fixture already has v1.3.0's shape; the frozen hydrate is its behaviour.
    const hop1 = db.images.map(i => userVisible(i, frozenSettings))

    // Hop 2: opened in v2 — additive migration, then the live hydrate.
    const migrated = migrateProjectDB(db as never)
    if (migrated.status !== "ok")
      throw new Error(`${label}: migration returned "${migrated.status}", expected "ok"`)
    const v2db = migrated.db as unknown as Db
    expect((migrated.db as unknown as { schemaVersion: number }).schemaVersion).toBe(CURRENT_SCHEMA)
    expect(v2db.images.map(i => userVisible(i, liveSettings))).toEqual(hop1)

    // Hop 3: rolled back to v1.3.0 — additive-only means dropping the new field recovers the exact v1 db
    // (the rollback guarantee, SRS-DAT-005), and its frozen hydrate must still agree with hop 1.
    const rolledBack: Record<string, unknown> = { ...(migrated.db as unknown as Record<string, unknown>) }
    delete rolledBack.schemaVersion
    expect(rolledBack).toEqual(db)
    expect((rolledBack as unknown as Db).images.map(i => userVisible(i, frozenSettings))).toEqual(hop1)
  })
}

describe("upgrade rehearsal: every compat-corpus project (SRS-DAT-010)", () => {
  rehearse("single-file database", C.makeDb(40) as unknown as Db)
  rehearse(
    "database written by an older build (missing fields, unknown ones, NaN junk)",
    C.makeLegacyDb() as unknown as Db
  )
  rehearse("large (sharded-on-disk) database", C.makeDb(1200, "opfs") as unknown as Db)
})
