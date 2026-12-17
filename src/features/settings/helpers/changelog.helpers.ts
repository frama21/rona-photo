import { NODE_KEYS } from "../constants"
import type { Bullet, ChangeGroup, ChangelogParse, Inline, Release } from "../types"

/**
 * Splits one line of changelog markdown into text, **bold**, *italic*, `code` and [links](https://…). Anything else stays
 * literal text; nothing is ever treated as HTML.
 * @param src - The line.
 * @returns The inline pieces.
 */
export function parseInline(src: string): Inline[] {
  const RULES: Array<{ re: RegExp; make: (m: RegExpExecArray) => Inline }> = [
    { re: /^`([^`]+)`/, make: m => ({ kind: "code", text: m[1] }) },
    { re: /^\*\*(.+?)\*\*/, make: m => ({ kind: "bold", children: parseInline(m[1]) }) },
    {
      re: /^\[(.+?)\]\(([^)\s]+)\)/,
      make: m => ({ kind: "link", children: parseInline(m[1]), href: m[2].startsWith("https://") ? m[2] : null })
    },
    { re: /^\*([^*\s][^*]*?)\*/, make: m => ({ kind: "italic", children: parseInline(m[1]) }) },
    { re: /^_([^_\s][^_]*?)_(?!\w)/, make: m => ({ kind: "italic", children: parseInline(m[1]) }) }
  ]

  const out: Inline[] = []
  let text = ""
  let rest = src
  /** Moves the plain text collected so far into the output. */
  const flush = () => {
    if (text) out.push({ kind: "text", text })
    text = ""
  }
  while (rest.length > 0) {
    // `_` only opens italics at a word start, so snake_case and file_names stay literal.
    const prev = src[src.length - rest.length - 1]
    const rule = RULES.find(r => !(rest.startsWith("_") && prev && /\w/.test(prev)) && r.re.test(rest))
    const m = rule ? rule.re.exec(rest) : null
    if (rule && m) {
      flush()
      out.push(rule.make(m))
      rest = rest.slice(m[0].length)
    } else {
      text += rest[0]
      rest = rest.slice(1)
    }
  }
  flush()
  return out
}

/**
 * Reads a Keep a Changelog document: releases (`## [x.y.z] - date`, newest first as written), their `###` groups and the
 * bullets in them (one level of nesting, wrapped continuation lines joined). Text before the first release is ignored;
 * a release's own text before its first group is its intro.
 * @param raw - The CHANGELOG.md text.
 * @returns The releases, in document order.
 */
export function parseChangelog(raw: string): Release[] {
  const state: ChangelogParse = {
    releases: [],
    release: null,
    group: null,
    bullet: null,
    parent: null,
    introText: "",
    last: null,
    sources: new WeakMap<Bullet, string>()
  }
  for (const line of raw.split("\n")) readLine(state, line)
  closeIntro(state)
  return state.releases
}

/**
 * Reads one line of the document into the parse state.
 * @param s - The parse state.
 * @param line - The line.
 */
function readLine(s: ChangelogParse, line: string): void {
  const head = /^## \[([^\]]+)\](?: - (\d{4}-\d{2}-\d{2}))?/.exec(line)
  const sub = /^### (.+)/.exec(line)
  const item = /^(\s*)- (.*)/.exec(line)
  const cont = line.trim()
  if (head) openRelease(s, head[1], head[2] ?? null)
  else if (!s.release) return
  else if (sub) openGroup(s, s.release, sub[1].trim())
  else if (item && s.group) addBullet(s, s.group, item[1].length >= 2, item[2])
  else if (cont) addContinuation(s, cont)
}

/**
 * Turns the collected intro lines into inline pieces.
 * @param s - The parse state.
 */
function closeIntro(s: ChangelogParse): void {
  if (s.release && s.introText) s.release.intro = parseInline(s.introText.trim())
}

/**
 * Starts a release (`## [version] - date`).
 * @param s - The parse state.
 * @param version - The version, or `Unreleased`.
 * @param date - `YYYY-MM-DD`, or null.
 */
function openRelease(s: ChangelogParse, version: string, date: string | null): void {
  closeIntro(s)
  s.release = { version, date, intro: [], groups: [] }
  s.releases.push(s.release)
  s.group = null
  s.bullet = null
  s.parent = null
  s.introText = ""
  s.last = "intro"
}

/**
 * Starts a `###` group inside a release.
 * @param s - The parse state.
 * @param release - The release it belongs to.
 * @param title - The group's title.
 */
function openGroup(s: ChangelogParse, release: Release, title: string): void {
  closeIntro(s)
  s.introText = ""
  s.group = { title, bullets: [] }
  release.groups.push(s.group)
  s.bullet = null
  s.parent = null
  s.last = null
}

/**
 * Adds a bullet to a group, nested under the last top-level bullet when it is indented.
 * @param s - The parse state.
 * @param group - The group it belongs to.
 * @param indented - Whether the bullet is indented.
 * @param text - The bullet's text.
 */
function addBullet(s: ChangelogParse, group: ChangeGroup, indented: boolean, text: string): void {
  const node: Bullet = { inline: parseInline(text), children: [] }
  s.sources.set(node, text)
  if (indented && s.parent) {
    s.parent.children.push(node)
  } else {
    group.bullets.push(node)
    s.parent = node
  }
  s.bullet = node
  s.last = "bullet"
}

/**
 * Joins a wrapped continuation line to the bullet or the intro it follows.
 * @param s - The parse state.
 * @param cont - The trimmed line.
 */
function addContinuation(s: ChangelogParse, cont: string): void {
  if (s.last === "bullet" && s.bullet) {
    const joined = `${s.sources.get(s.bullet) ?? ""} ${cont}`
    s.sources.set(s.bullet, joined)
    s.bullet.inline = parseInline(joined)
  } else if (s.last === "intro") {
    s.introText += (s.introText ? " " : "") + cont
  }
}

/**
 * A release date for display, e.g. "Sep 30, 2026" (the changelog is English).
 * @param iso - `YYYY-MM-DD`.
 * @returns The formatted date.
 */
export function formatReleaseDate(iso: string): string {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(iso))
}

/**
 * A React key for a parsed changelog node: its own identity, so it stays the same however the list around it changes.
 * @param node - A bullet or an inline piece.
 * @returns A key unique to that node.
 */
export function nodeKey(node: object): number {
  let key = NODE_KEYS.ids.get(node)
  if (key === undefined) {
    key = ++NODE_KEYS.last
    NODE_KEYS.ids.set(node, key)
  }
  return key
}
