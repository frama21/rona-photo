# ADR-0046 — Size budget after the dependency upgrade (initial JS shrunk, two vendor chunks raised)

**Status:** Accepted · 2026-11-29 (user rule: shrink first; raise a budget only when a chunk truly cannot fit).

**Context.** After the upgrade of every dependency (commit 900f399) `check:size` was red: `__initial` 279,990 B gzip
(budget 254,000; it was already about 264,400 B before the upgrade), `exif-reader` 48,818 (39,257), `react-vendor`
67,516 (61,269) and `ui-vendor` 8,682 (7,500).

**What was done.**

| Chunk          | Before  | After   | Budget now | How                                                                                                                                                                                                |
| -------------- | ------- | ------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `__initial`    | 279,990 | 231,905 | 239,000    | Welcome and boot no longer load the catalog pipeline (import, thumbnails, decode, mirror, export engine); see below.                                                                               |
| `exif-reader`  | 48,818  | 33,857  | 34,900     | EXIF is read with exifreader's composable API: only the formats RONA decodes and the 18 tags `extractExif` reads, instead of the whole library (XMP, IPTC, ICC, maker notes). Pinned as one chunk. |
| `react-vendor` | 67,516  | 67,516  | 69,600     | React 19.3's own growth. Nothing in the app can shrink it (one copy of `react`, `react-dom`, `scheduler`; no duplicates).                                                                          |
| `ui-vendor`    | 8,682   | 8,682   | 8,950      | lucide-react 1.82 icons are larger than 1.25's. The chunk holds only icons the app imports by name; fewer would mean removing icons, which is not allowed.                                         |

**Initial JS.** `init.service`, the router, Welcome's store and actions, and the global shortcuts imported the whole
catalog barrel. The project registry (recent list, folder handles) is now its own small module; `syncCatalog`,
`refreshCatalog`, `openProject` and Welcome's open/import/delete actions are dynamic imports (the catalog chunk is warmed
while Welcome is idle, with the project screens); the interrupted-export resume code and the catalog ambiguity dialog load
on demand. Behaviour is unchanged.

**Decision.** `scripts/size-budget.json`: `__initial` 239,000, `exif-reader` 34,900, `react-vendor` 69,600 (measured +
3 %), `ui-vendor` 8,950 (measured + 3 %).

**Consequences.** The two lowered budgets keep the savings from creeping back; the two raised ones still catch further growth.
