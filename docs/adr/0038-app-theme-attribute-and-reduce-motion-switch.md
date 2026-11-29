# ADR-0038 — Theme as `data-theme`, Reduce animations as the only motion switch, suite motion tokens

**Status:** Accepted · 2026-11-14 (owner decisions for the creative-suite design system, tracked in the workspace Notion
hub row E1-6). Amends ADR-0035 only where it names motion; nothing earlier is superseded.

**Context.** RONA, NATA and KALA share one design system (`design-system/`, ADR-0037). Its guide fixes three things RONA
did differently:

- the theme is an attribute on `<html>`, not a class;
- reduce motion is an app switch, not the OS media query;
- motion uses one set of curves and durations.

**Decision.**

- **Theme.** `<html data-theme="dark|light">` replaces the `.dark` class. Dark is the default; only Dark and Light
  exist. `src/app/theme-init.ts` sets it before first paint, `ThemeProvider` keeps it in sync, `tokens.css` uses
  `:root[data-theme="dark"]` and Tailwind's `dark:` variant follows it. The stored `ui.theme` value (`"dark"` or
  `"light"`) does not change, so no data migration is needed.
- **Reduce animations.** Settings ▸ Appearance has one switch, off by default, mirrored on `<html data-reduce-motion>`.
  The OS `prefers-reduced-motion` setting triggers it too (amended: the OS setting is read again; `ThemeProvider`
  mirrors the switch and the OS setting on the attribute, and the switch only adds to the OS setting). When on, movement and
  scaling are removed and fades stay (an entrance becomes a plain fade; transitions keep only opacity and colour); View
  Transitions, smooth scrolling and the pulse on rotate are skipped.
- **Motion tokens.** `--dur-fast/base/slow` are 120/180/280 ms. `--ease-out` is `cubic-bezier(0.23, 1, 0.32, 1)`,
  `--ease-in-out` is `cubic-bezier(0.77, 0, 0.175, 1)`, `--ease-sheet` is `cubic-bezier(0.32, 0.72, 0, 1)`, and `--ease`
  is an alias of `--ease-out`.
- **No animation on frequent keyboard paths.** The action HUD plays its entrance only when it appears, the slider
  thumb and fill move instantly, a section or tool switch is a quick fade with no movement, panel blocks no longer
  stagger, and a screen change made from the keyboard skips the View Transition.

**Consequences.**

- **Accessibility.** A user who relies on the OS setting gets less motion automatically, as before; the switch in
  Settings adds to it and persists.
- **Guards and tests.** `scripts/check-contrast.ts` reads the dark block by its new selector. The reduced-motion e2e
  asserts that no animation moves or scales, instead of that every duration collapses.
- **Docs.** SRS-DSN-002, SRS-DSN-004, SRS-A11-016, REQ-DSN-004 and TC-053 describe the new behaviour.
