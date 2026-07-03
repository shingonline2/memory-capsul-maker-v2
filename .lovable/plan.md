# Phase 13 — Make Edit visible, make UI language deterministic, make subtitles readable

## Milestone context

Roadmap next item after Phase 12. Phase 12 shipped a `headerAction` slot,
removed AI retry, and rewired i18n. Users report the Edit action is still
missing on a real chapter view and the chrome still renders raw keys
(`nav.home`, `trip.members`, `trip.steps`). New addition this round: the
chapter subtitle is too short and sits on top of the hero gradient where it
is hard to read.

I re-read `PRD.md` v2.6 (§3, §5, §10, decisions D7–D11), Phase 12's plan,
`src/components/app-shell.tsx`, `src/components/bottom-nav.tsx`,
`src/lib/i18n.ts`, `src/routes/_authenticated/trips.$tripId.chapters.$chapterId.tsx`,
`src/routes/_authenticated/trips.$tripId.chapters.$chapterId.edit.tsx`, and
`src/lib/chapters.server.ts` (schema, prompts, orchestrator).

## Northstar / success moment

A returning user opens a chapter on mobile and:
- Sees Back, Edit, and the account menu together in the top bar. Edit is
  obvious and tappable.
- Bottom nav and trip tabs read as real words in the selected language;
  no `nav.home`, `trip.members`, or `trip.steps` ever leaks through.
- Switching English ⇄ 繁體中文 updates the chrome and persists on refresh.
- The chapter subtitle is a real paragraph (roughly 1.5 sentences per
  memory in the chapter), rendered in a readable typographic block below
  the hero — not overlaid on the gradient.

## Build scope

### A. Deterministic UI translation (kill the raw-key leak for good)

Root cause: app chrome depends on `react-i18next` hook timing across route
chunks. Each patch has been async or race-prone. Fix once by removing the
race from app chrome.

- Rewrite `src/lib/i18n.ts` into a synchronous, dependency-free UI language
  store built on `localStorage["mc.lang"]` (SSOT per PRD D8):
  - `readAppLanguage()`, `setAppLanguage(code)` (writes storage, updates
    `<html lang>`, dispatches `mc:languagechange`), `useAppLanguage()` via
    `useSyncExternalStore`, `useAppT()` returning `t(key, params)` from a
    single in-module dictionary with `_one`/`_other` plural handling.
  - Default language on a brand-new device: read `navigator.language` once
    at first read and fall back to `en`. After that, storage is
    authoritative.
- Replace every `useTranslation()` call site in app chrome and routed
  pages with `useAppT()`:
  - `app-shell.tsx`, `bottom-nav.tsx`, `language-switcher.tsx`,
    `recent-captures.tsx`
  - trips: index, new, edit, `$tripId` layout, index (home), library,
    capture, resources/$resourceId
  - chapters: index, new, `$chapterId` detail, `$chapterId/edit`
- Remove `react-i18next` / `i18next-browser-languagedetector` from the
  chrome/route path. If any leaf still imports them, remove those imports.
- Add a build-time source guard: `rg` for `useTranslation\(` in `src/` —
  must return 0 hits when I claim done.

### B. Chapter Edit discoverability (top-bar action + hero fallback)

Root cause: `headerAction` shipped, but the visible outcome still fails.
Give it a stable rail and a second in-content affordance so it can never
disappear.

- `AppShell`: render `headerAction` in a dedicated right-side rail with
  fixed height, pointer-events on, and no `absolute` positioning; mobile
  header order is Back | flex spacer | headerAction | account menu, desktop
  keeps headerAction on the right of the back row.
- Chapter detail:
  - Header action becomes an icon+label pill: `Pencil` + translated
    "Edit chapter", high-contrast, `z-30`.
  - Add a secondary "Edit chapter" link in the subtitle block below the
    hero (see §D) so the action is always visible in the content itself.
  - Remove all `absolute` positioning on route-level top-right actions
    (keeps PRD D11 header contract).

### C. Long-form, readable chapter subtitle

PRD §5 already lets the chapter carry a subtitle authored in the trip's
`default_language` (D9). The current implementation caps subtitle at 220
chars and renders it as one line on the hero gradient — both are the
reason it feels short and unreadable. Fix both without changing the PRD's
intent (still one authored subtitle field, still trip-language, still
part of the immutable AI author pass but editable by the owner).

- Target length rule (new, explicit): the subtitle is a paragraph of
  approximately `ceil(1.5 × memoryCount)` sentences, clamped to
  `[3, 24]` sentences, so a 2-memory chapter still gets 3 sentences and
  a 20-memory chapter gets ~24. Applies to both `grounded_story` and
  `magazine_style` modes.
- `src/lib/chapters.server.ts`:
  - Bump `subtitle` maxLength in both the Zod schema and the AI JSON
    schema from 220 → 2000 characters (well above 24 sentences worth of
    prose in EN or 繁中).
  - Pass `targetSentences = clamp(ceil(1.5 * resources.length), 3, 24)`
    into the prompt and the JSON schema `minLength` bump on subtitle
    (`minLength = targetSentences * 20` as a soft floor, still nullable
    only if AI must fall back).
  - Update the two prompt variants to require: "Write a paragraph
    subtitle of about `${targetSentences}` sentences, grounded in the
    brief, in the trip's language. Keep it readable — no bullet lists,
    no headings."
  - Server-side post-check: if AI returns a subtitle shorter than
    `targetSentences - 2` sentences, re-issue one repair call with the
    same schema (single retry, then accept whatever comes back — fail
    loud per Phase 12 ADR only on transport errors, not on soft length).
- Data note: `chapters.spec_json` is `jsonb`. Subtitle lives inside
  `spec_json.subtitle`. No column migration. Existing rows keep their
  short subtitle unchanged and remain valid under the widened schema.
- Chapter edit route: bump the `Textarea` `rows` and remove any
  `maxLength` cap so owners can extend the subtitle to match.

### D. Subtitle rendering (readability, not decoration)

- Hero keeps only the eyebrow "Chapter" label and the title. Remove the
  subtitle from the gradient overlay.
- New "chapter intro" block right below the hero, on the page's
  background surface: max-width prose column, serif display for the
  first line, generous leading, proper contrast, and the secondary
  "Edit chapter" link (§B) tucked at the block's end.
- Fully responsive (single column mobile, constrained prose width
  desktop) and reduced-motion friendly.

### E. Backend policy reconciliation (PRD §10 says server-only caches)

Current backend grants `authenticated` read on `weather_cache` and
`geocode_cache`, which drifts from PRD §10 (server-only). Fix in this
milestone since it's small and adjacent to the AI author path we're
touching.

- Migration is policy/grant only. It does NOT drop or recreate the tables
  and does NOT touch existing rows.
- Revoke `authenticated` privileges on `weather_cache` and `geocode_cache`.
- Drop any `authenticated` SELECT policies on those tables.
- Leave `service_role` and any server-side access intact.

### F. Living docs (SSOT reconciliation, PRD unchanged in intent)

- Save this plan as `plan/13-edit-i18n-proof.md`.
- Add row 13 to `Product_Roadmap.md` linking to it.
- After build: append CHANGELOG entry, add ADRs for
  (1) synchronous local i18n store, (2) header-action rail contract,
  (3) subtitle length rule + widened schema, (4) cache table policy
  reconciliation.
- PRD text: no substantive change. Add a one-line clarification under §5
  that the subtitle length scales with memory count and is rendered as
  a readable prose block (documents what §5 already permits; not a new
  feature).

## Risk review against PRD and existing system

Checked item by item.

- **PRD alignment.**
  - §3, §5, D7, D9: chapter has title + subtitle + per-day summary,
    editable by owner, trip-language for authored text. Widened subtitle
    length and readable rendering stay inside this contract. Editor
    still edits the same field.
  - D8: `localStorage["mc.lang"]` is UI-language SSOT. Deterministic
    store keeps that; `profiles.ui_language` stays dormant (documented
    non-blocking, not activated as a parallel truth).
  - D10 (identity rule): unchanged. Prompts keep the identity rule and
    only grow in length target.
  - D11 (header contract): route-level absolute headers forbidden;
    plan enforces this via the `headerAction` rail.
  - §10 server-only caches: reconciled in §E.
- **Duplicated state / parallel data.** None introduced. The
  deterministic i18n store *removes* a parallel truth (the async
  `i18next` singleton) rather than adding one. Subtitle continues to live
  only inside `spec_json`.
- **Existing feature regressions.**
  - Chapter view: still renders title, insights, map, days. Subtitle
    just moves from gradient overlay to a dedicated block; short
    legacy subtitles still render correctly there.
  - Chapter edit: field grows; save path unchanged.
  - Language switcher: continues to persist to `localStorage`.
  - Auto-detect first-visit language: preserved via one-time
    `navigator.language` read.
- **Table changes with existing data.**
  - No `ALTER TABLE` or drop on `chapters`, `resources`,
    `resource_enrichments`, `trips`, or `trip_members`.
  - `weather_cache` / `geocode_cache`: policy/grant revocation only —
    no data touched, no drop-and-recreate.
- **Security.** Cache reconciliation tightens access. RLS on all user
  tables stays enabled. No secrets moved to the client. Widened
  subtitle content is authored server-side and validated by Zod before
  persist.
- **Failure modes.**
  - AI returns short subtitle → single repair retry, then accept.
  - AI returns overly long subtitle → cap at 2000 chars server-side.
  - Existing chapters with 220-char subtitle → still valid, render in
    the new block; owner can extend via edit.

## Verification I will run before claiming done

1. Source guard: `rg -n "useTranslation\\(" src/` returns nothing;
   `rg -n "nav\\.home|trip\\.members|trip\\.steps" src/` only matches
   the dictionary file.
2. Unauthenticated preview: landing renders, no raw keys.
3. Authenticated flows (when a session is available in the sandbox):
   - Hard refresh in EN on trip + chapter routes: chrome shows real
     words; `document.documentElement.lang === 'en'`.
   - Switch to 繁中, hard refresh: chrome shows Chinese; `lang` matches.
   - Chapter detail on mobile viewport (375px): Edit visible in top
     bar AND under the subtitle block; both navigate to edit route.
   - Generate a new chapter with 4 memories → subtitle is ~6 sentences,
     readable, in trip language.
   - Generate a chapter with 12 memories → subtitle is ~18 sentences,
     no overflow, still readable.
   - Edit the subtitle to shorter/longer text → save, reopen, persists.
4. Backend linter clean; `weather_cache` / `geocode_cache` have no
   `authenticated` grants or policies.
5. Secret scan across `src/` finds no leaked keys (`.env` excluded).
6. If sandbox is signed out, I say so honestly rather than asserting
   authenticated flows worked.

## Files expected to change

- `src/lib/i18n.ts` — deterministic store + dictionary
- `src/components/app-shell.tsx` — action rail, deterministic labels
- `src/components/bottom-nav.tsx` — deterministic labels
- `src/components/language-switcher.tsx` — use new store
- `src/components/recent-captures.tsx` — deterministic labels
- All routed pages listed in §A — swap hook
- `src/routes/_authenticated/trips.$tripId.chapters.$chapterId.tsx` —
  header action pill + subtitle intro block + secondary Edit link
- `src/routes/_authenticated/trips.$tripId.chapters.$chapterId.edit.tsx` —
  larger subtitle textarea
- `src/lib/chapters.server.ts` — widened subtitle schema, target
  sentences, prompt update, single repair retry
- Backend migration — policy/grant reconciliation only, no table
  structure or data changes
- `plan/13-edit-i18n-proof.md`, `Product_Roadmap.md`, `CHANGELOG.md`,
  `DECISIONS.md`, `PRD.md` (one-line §5 clarification), `ARCHITECTURE.md`
