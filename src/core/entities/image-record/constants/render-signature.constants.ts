/**
 * Bump when a shader/engine change alters output for unchanged settings, to
 * force every cached thumbnail to lazily rebuild.
 */
export const THUMB_ENGINE_VERSION = 1

/**
 * The sentinel for "the stored thumbnail already matches" — i.e. a non-RAW
 * photo with no edits, whose import thumbnail was decoded from the same pixels
 * Develop starts from. It maps to the legacy `${id}.jpg` filename, so existing
 * catalogs need no migration.
 */
export const SOURCE_SIG = "0"
