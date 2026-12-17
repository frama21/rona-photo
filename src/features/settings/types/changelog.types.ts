/** A piece of inline text in a changelog line. `link` has an `href` only when it is a safe https address. */
export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold" | "italic"; children: Inline[] }
  | { kind: "code"; text: string }
  | { kind: "link"; children: Inline[]; href: string | null }

/** One bullet, with its nested bullets. */
export interface Bullet {
  inline: Inline[]
  children: Bullet[]
}

/** A `### Added` (etc.) block of a release. */
export interface ChangeGroup {
  title: string
  bullets: Bullet[]
}

/** One `## [version] - date` block. `date` is null for [Unreleased]. */
export interface Release {
  version: string
  date: string | null
  intro: Inline[]
  groups: ChangeGroup[]
}

/** The reader's position while a changelog is parsed line by line. */
export interface ChangelogParse {
  releases: Release[]
  release: Release | null
  group: ChangeGroup | null
  bullet: Bullet | null
  /** The last top-level bullet: an indented bullet nests under it. */
  parent: Bullet | null
  introText: string
  /** Where a wrapped continuation line goes. */
  last: "intro" | "bullet" | null
  /** The raw text of each bullet, so a continuation line can be joined and re-parsed. */
  sources: WeakMap<Bullet, string>
}
