# Plan 12 — Edit slot, fail-loud AI, i18n race fix (revised, approved)

Filed 2026-06-29 16:02 HKT. Status: shipping. Supersedes the earlier draft of this file after re-reading PRD.md and current code.

## Goal (the magic)

A returning user opens a generated chapter on their phone, sees real labels on the first frame in their chosen language, taps **Edit** without hunting, tweaks a heading, saves. If the AI ever fails, the toast tells them exactly why so they can act — never silent, never lying.

## Scope

### A. `AppShell.headerAction` slot — make Edit reachable
- Add `headerAction?: ReactNode` to `AppShell`. Render it inside the existing top-row affordance bar (mobile: between Back and the `⋯` menu; desktop: right side of the Back-pill row).
- Chapter route (`trips.$tripId.chapters.$chapterId.tsx`) passes its Edit pill into `headerAction` and removes the `absolute right-4 top-4` button currently buried under `AppShell`'s `z-20` overlay.
- **Decision**: do NOT migrate the resource-detail pencil — already inline inside each section row, not an absolute pill, so no overlap.

### B. Synchronous i18n — kill the `nav.home` flash
- Drop `i18next-browser-languagedetector`.
- In `src/lib/i18n.ts`, read `localStorage["mc.lang"]` synchronously, normalise (`zh*` → `zh-Hant`, else `en`), pass as `lng` to `i18n.init`.
- First-visit fallback is `en`; the `⋯` → Language switcher is the one writer. SSOT for persisted choice = `localStorage["mc.lang"]`.
- Export `setAppLanguage(code)` — writes localStorage, calls `i18n.changeLanguage`, mirrors `document.documentElement.lang`. AppShell + LanguageSwitcher use it.
- `__root.tsx` `<html lang>` reads `i18n.language` at first render.

### C. Fail-loud AI Gateway
- `src/lib/enrichment.server.ts`: remove the `RETRY_DELAYS_MS` loop. One call, one outcome. On non-OK, throw `AI Gateway <status>: <reason snippet>` with a specific addendum for `524` and `429`. Keep the one schema-repair retry (deterministic correction, not transient).
- User-initiated **Retry** on resource detail stays.

### D. PRD reconciliation → v2.6
- §5: drop "chapter editing" from out-of-scope; AI re-generation of chapter prose stays out-of-scope (editorial fields ARE editable).
- §6: enrichment fails loud, no silent transient retries.
- §G12: chapters are editor-mutable, AI-immutable.
- §7 D11: header-level route actions go through `AppShell.headerAction`; no absolute top-right pills.

### E. Living docs
- DECISIONS.md: ADR-0047 (sync i18n, detector removed), ADR-0048 (fail-loud enrichment), ADR-0049 (chapters editor-mutable, AI-immutable).
- CHANGELOG.md: Phase 12 entry.
- Product_Roadmap.md: Phase 12 → shipped.

## File touch-list

```
src/components/app-shell.tsx
src/components/language-switcher.tsx
src/routes/_authenticated/trips.$tripId.chapters.$chapterId.tsx
src/lib/i18n.ts
src/routes/__root.tsx
src/lib/enrichment.server.ts
PRD.md                  # → v2.6
DECISIONS.md            # ADR-0047, 0048, 0049
CHANGELOG.md
Product_Roadmap.md
```

## Verification

1. Hard refresh `/trips/:id/chapters/:id` in `en` and `zh-Hant`: bottom nav, sidebar, headings render real labels on the very first frame.
2. Mobile (375×812) chapter detail: Edit pill is visible in the top bar, not occluded by `⋯`. Click navigates to edit route.
3. Force enrichment failure → toast shows `AI Gateway <status>: <reason>`, no retry attempts in server logs.
4. Switch language en↔zh-Hant → persists across refresh; `document.documentElement.lang` matches.

## Out of scope (deferred, NOT cut)

- EXIF preservation through canvas downsample.
- Disabled "More" bottom-nav tab.
- Chapter AI prompts / model changes.
