# ADR-0015 — Storybook (narrowed) for component docs and interaction checks; screenshot baselines via Playwright

**Status:** Accepted · 2026-09-19 (P0, WP-0.6)

**Context.** One developer (D-15); the kit swap touches every component once.

**Decision.** Stories for the custom domain controls and the most-used components first (PRD cut line 1); screenshot baselines through Playwright (3 breakpoints × 2 themes × 2 locales) rather than a hosted service.

**Consequences.** Storybook is a new dev dependency; add it in P2 (WP-2.9), not before.

**Update · 2026-09-20 (WP-2.9c).** Storybook 10.6 with `@storybook/react-vite` and the a11y addon is in (`pnpm storybook`, `pnpm build-storybook`). Stories sit next to their component (`*.stories.tsx`): 10 `shared/ui` components (Button, Badge, Banner, Checkbox, Switch, Input, NumberField, Slider, ToggleGroup, Progress, Skeleton) and 2 domain controls (RatingStars, ColorLabelDot), each with its default/disabled/invalid/loading variants. Theme and language are toolbar globals, so every story is reviewable in both. The app's Vite config is reused minus the PWA plugin. The automated check is `pnpm test:stories` (its own Playwright config, so the app servers do not start): every story × light/dark × en/id must have no critical or serious axe violation. Stories are excluded from the literal scanner and from coverage. Still to add (cut line 1): overlays (Dialog, Menu, Select), Tabs, Accordion, Tooltip, and the remaining domain controls (AdjustmentSlider, ColorWheel, Histogram).
