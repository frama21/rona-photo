# ADR-0042 — The phone / desktop layout split is the width alone (720 px)

**Status:** Accepted · 2026-11-15 (owner decision relayed from the creative-suite design guide, AppShell README).
Supersedes the pointer rule of UID §5.4 ("desktop = at least 1024 px AND a fine pointer").

**Context.** RONA chose the phone layout for any touch tablet and for any browser that reports no hover, because width
alone cannot tell a landscape tablet from a laptop. A headless browser at 1440 px (no hover) therefore showed the phone
layout, and a laptop without a mouse did too. The suite's guide makes the work screen's layout a matter of width only.

**Decision.** `md` (the Tailwind variant) and `DESKTOP_QUERY` are `width >= 720 px`: the desktop layout from 720 px up, the
phone layout below. The pointer only drives hover effects, the drag hint and the shortcut legend
(`(pointer: coarse) and (hover: none)` hides the last two).

**Consequences.** A touch tablet in landscape now gets the desktop layout (its controls keep the 44 px touch targets
through `pointer-coarse:`). Between 720 and 1023 px the side panels leave a narrow canvas; the panels can be collapsed.
Tests that relied on "touch means phone layout" at wide viewports must set a phone width instead.
