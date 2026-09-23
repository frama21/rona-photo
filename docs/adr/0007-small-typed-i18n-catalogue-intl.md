# ADR-0007 — Small typed i18n catalogue + Intl

**Status:** Accepted · 2026-09-19 (P0, WP-0.6)

**Context.** Two locales, plural rules trivial, bundle size matters.

**Decision.** `t(key, params)` over typed `en`/`id` catalogues, `Intl.PluralRules`, lazy locale chunks (SDD §10.3).

**Consequences.** Missing Indonesian keys fail typecheck. Revisit (Lingui/FormatJS) if rules outgrow it.
