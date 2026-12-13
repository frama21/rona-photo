import type { Bullet, ChangeGroup, Inline, Release } from "../types/changelog.types"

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
      make: m => ({ kind: "link", children: parseInline(m[1]), href: /^https:\/\//.test(m[2]) ? m[2] : null })
    },
    { re: /^\*([^*\s][^*]*?)\*/, make: m => ({ kind: "italic", children: parseInline(m[1]) }) },
    { re: /^_([^_\s][^_]*?)_(?![\w])/, make: m => ({ kind: "italic", children: parseInline(m[1]) }) }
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
    const rule = RULES.find(r => !(rest[0] === "_" && prev && /\w/.test(prev)) && r.re.test(rest))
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
  const releases: Release[] = []
  let release: Release | null = null
  let group: ChangeGroup | null = null
  let bullet: Bullet | null = null
  let parent: Bullet | null = null
  let introText = ""
  let lastText: { target: "intro" | "bullet" } | null = null
  /** Turns the collected intro lines into inline pieces. */
  const closeIntro = () => {
    if (release && introText) release.intro = parseInline(introText.trim())
  }
  const sources = new WeakMap<Bullet, string>()

  for (const line of raw.split("\n")) {
    const head = /^## \[([^\]]+)\](?: - (\d{4}-\d{2}-\d{2}))?/.exec(line)
    if (head) {
      closeIntro()
      release = { version: head[1], date: head[2] ?? null, intro: [], groups: [] }
      releases.push(release)
      group = bullet = parent = null
      introText = ""
      lastText = { target: "intro" }
      continue
    }
    if (!release) continue
    const sub = /^### (.+)/.exec(line)
    if (sub) {
      closeIntro()
      introText = ""
      group = { title: sub[1].trim(), bullets: [] }
      release.groups.push(group)
      bullet = parent = null
      lastText = null
      continue
    }
    const item = /^(\s*)- (.*)/.exec(line)
    if (item && group) {
      const node: Bullet = { inline: [], children: [] }
      sources.set(node, item[2])
      if (item[1].length >= 2 && parent) {
        parent.children.push(node)
      } else {
        group.bullets.push(node)
        parent = node
      }
      bullet = node
      node.inline = parseInline(item[2])
      lastText = { target: "bullet" }
      continue
    }
    const cont = line.trim()
    if (!cont) continue
    if (lastText?.target === "bullet" && bullet) {
      const joined = `${sources.get(bullet) ?? ""} ${cont}`
      sources.set(bullet, joined)
      bullet.inline = parseInline(joined)
    } else if (lastText?.target === "intro") {
      introText += (introText ? " " : "") + cont
    }
  }
  closeIntro()
  return releases
}

/**
 * A release date for display, e.g. "30 Sep 2026" (the changelog is English).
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
