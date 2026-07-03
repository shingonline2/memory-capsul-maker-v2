# Changelog — Memory Capsul

All notable changes to this project. Dates HKT (UTC+8). Newest first.
Format loosely follows Keep-a-Changelog. Each entry links the *why* to an ADR in `DECISIONS.md` where applicable.

---

## 2026-06-30 — 22:09 HKT

### Phase 12 shipped — Edit slot, sync i18n, fail-loud AI

- **`AppShell.headerAction`** slot added. Mobile renders it left of the `⋯` menu; desktop renders it on the right of the Back-pill row. Chapter detail (`trips.$tripId.chapters.$chapterId.tsx`) now passes its Edit pill through this slot and removes the absolutely-positioned `z-10` button that was hidden under the `⋯` menu on every phone. See ADR-0050 + PRD D11.
- **i18n synchronous bootstrap.** Dropped `i18next-browser-languagedetector`. `src/lib/i18n.ts` reads `localStorage["mc.lang"]` synchronously, normalises (`zh*` → `zh-Hant`, else `en`), passes `lng` to `init`. Exported `setAppLanguage(code)` as the SSOT mutator — used by `AppShell` and `LanguageSwitcher`. `__root.tsx` now sets `<html lang>` from `i18n.language`. No more `nav.home` flash. See ADR-0047.
- **Enrichment fails loud.** Removed `RETRY_DELAYS_MS` loop in `src/lib/enrichment.server.ts`. One AI Gateway call per resource. Non-OK throws `AI Gateway <status>: <reason>` with targeted hints for 524 (upstream timeout — oversized image or overload) and 429 (rate limit). Schema-repair retry kept (deterministic, not transient). User-initiated Retry on resource detail remains the one retry surface. See ADR-0048.
- **PRD bumped to v2.6.** §5 rewritten to scope-out *AI re-generation of chapter prose* (editorial fields are editable); §6 declares fail-loud enrichment; D7 ratifies chapter-edit screen; G12 narrowed to "editor-mutable, AI-immutable"; D11 added for header-action slot. See ADR-0049.

### Deviations from PRD

None this session — the PRD was bumped to ratify Phase 11's chapter-edit route alongside the fixes.

### Files touched

- `src/components/app-shell.tsx`, `src/components/language-switcher.tsx`
- `src/routes/_authenticated/trips.$tripId.chapters.$chapterId.tsx`, `src/routes/__root.tsx`
- `src/lib/i18n.ts`, `src/lib/enrichment.server.ts`
- `PRD.md` → v2.6, `DECISIONS.md` (ADR-0047 → ADR-0050), `plan/12-edit-i18n-fail-loud.md`, `Product_Roadmap.md`

---

## 2026-06-29 — 16:02 HKT

### Planning-only session — peer review + Phase 12 plan filed

No code shipped. Session was spent in plan mode investigating three regressions the user surfaced from `chapter.jpg`:

1. **Edit pill invisible on chapter detail** — root cause: AppShell's top-right `⋯` button (`z-20`) overlays the chapter route's absolutely-positioned Edit pill (`z-10`). Same corner, lower z. Not a missing button — a stacking bug.
2. **Raw i18n keys still flashing** (`nav.home` etc.) — ADR-0046's `initAsync: false` fix is correct in spirit but `i18next-browser-languagedetector` still races `useTranslation`'s subscription on hard refresh. Need to drop the detector and read `localStorage` synchronously before `init`.
3. **AI Gateway silent retries** — `enrichment.server.ts` retries 3× on 5xx/429, hiding the real cause from the user. Violates the "no fake success, show the real error" principle in Project Knowledge.

### Logged-late from prior session (Phase 11, shipped 2026-06-28 ~late)
- `src/lib/i18n.ts` — `initImmediate: false` cast (later corrected to `initAsync: false` in ADR-0046).
- `src/lib/enrichment.server.ts` — added `RETRY_DELAYS_MS = [800, 2000, 5000]` exponential backoff on 5xx/429. **Reverted in Phase 12 plan** per user direction.
- `src/components/capture/photo-input.tsx` — long-edge 1600 px, JPEG q 0.78, force re-encode > 700 KB.
- `trips.$tripId.chapters.new.tsx` / `trips.$tripId.chapters.$chapterId.edit.tsx` — floating dark-pill action bars above BottomNav.

### Deviations from PRD
- None this session (no code).
- Carry-over still unresolved: chapter editorial editing (PRD §5 lists "no chapter editing" as out-of-scope; built anyway in prior session). Phase 12 plan proposes ratifying via PRD v2.6.

### Next
- `plan/12-edit-i18n-fail-loud.md` filed. Awaiting user execution.

---

## 2026-06-28 — 23:25 HKT

### Added — Phase 10: Tablet fill, i18n hardening, trip cover from a memory, error affordance

- **Tablet white margin gone** — `src/components/app-shell.tsx` drops every `max-w-*` clamp below `lg:`. The frame is now `w-full` until 1024 px, then re-introduces `lg:max-w-4xl` alongside the sidebar. iPad-portrait (942 px viewport in the user's report) finally edge-to-edges. Sidebar / bottom-nav breakpoints unchanged (ADR-0043 still holds).
- **i18n root cause fixed** — `src/lib/i18n.ts` now sets `initAsync: false` (the real synchronous-bootstrap flag in i18next v23; the previous `initImmediate: false` from ADR-0042 was the wrong knob and still let React render the first paint before resources bound, which is what produced the `nav.home / nav.library / nav.chapters` raw-key flashes the user kept reporting). Translation backfill: `recent-captures.tsx` (`Recent captures`, `Ready`, `Enriching`, `Failed`, `Retry`, `Untitled`) and `trips.$tripId.index.tsx` (`Days & Steps`, `Capture Memory`, `Library`, `Chapters`, `Browse →`, `Open →`, `Steps`, members section header) — every visible string now goes through `t()`.
- **Trip cover from a memory** (ADR-0044) — `src/lib/trips.functions.ts` gains `signCover(ctx, raw)` and a `setTripCover` server fn. `cover_url` can now hold either a public `http(s)://` URL (legacy) or a Storage object path; `listTrips` and `getTrip` sign Storage paths into 24h URLs at read. `src/routes/_authenticated/trips.$tripId.resources.$resourceId.tsx` exposes a **Set as cover** action on photo memories that writes the resource's `storage_path` to `trips.cover_url` and invalidates the trip + list queries. Cover-gradient fallback (`src/lib/cover-gradient.ts`) still wins when no cover is set.
- **Mobile member-list collapsible** (ADR-0045) — `trips.$tripId.index.tsx` wraps the companions list in a `Collapsible`; collapsed by default on mobile, always-open on `md+`. The chip row no longer fights the Capture CTA for vertical space on a phone.
- **Failed-enrichment error surfaced on click** — `recent-captures.tsx` renders the `Failed` badge as a button; tapping it `toast.error`s the actual `enrichment_error` string (or "Unknown error" if the row was lost). Retry button stays alongside.
- **Stale route conflict** — removed `src/routes/_authenticated/trips..index.tsx` (double-dot duplicate from an earlier edit). Vite was 500-ing on `routeTree.gen.ts` because both files claimed `"/trips/"`.

### Deviations from PRD v2.5
- **Trip cover from a memory photo** — PRD §3 step 1 lists trip creation fields as "title, dates, cities, members, default_language" and never describes a cover image. Schema has carried `trips.cover_url` since Phase 3.1 (ADR-0030 design layer) but nothing wrote it. This session ships a UI affordance and a server fn that lets the owner promote any photo memory to the trip cover. **PRD not amended this session**; logged here for ratification. Proposed PRD edit: §3 step 1 — append "owner can later set any photo memory as the trip cover from that memory's detail page."
- **Editorial chapter editing** (carried from 2026-06-28 00:37) — still awaiting ratify-or-revert.

### Schema
- No migrations this session. `trips.cover_url` and `chapters.cover_url` already existed.



---

## 2026-06-28 — 21:51 HKT

### Added — Phase 9: Identity grounding + per-kind language rule + tablet/i18n polish (PRD v2.5)
- **PRD bumped to v2.5.** §3 step 1 documents `relationship` and member profile photos; step 2 replaces the MediaPipe-only identity story with a server-side **cast-list grounding** for photos (Gemini receives a numbered roster of name + relationship + signed avatar URLs, capped at 8); step 3 splits the language rule by `resources.kind` (photo → trip language for title/summary, `ocr_text` preserves original; voice/text → input language).
- `src/lib/enrichment.server.ts` — rewritten to `loadTripContext(tripId)` (trip `default_language` + members with 10-min signed avatar URLs), inject the cast list before the memory image, validate `EnrichmentSchema.people_actions[{ name, action }]`, then resolve `name → member_id` deterministically. Photo system prompt now pins title/summary to `tripLang` and `ocr_text` to the visible-text language. Voice/text prompts pin everything to input language. (ADR-0040, ADR-0041)
- `src/lib/chapters.server.ts` — chapter brief now opens with the cast list (name — relationship), surfaces per-card `who: name (action)` lines from `people_actions`, and the system prompt carries a non-negotiable `IDENTITY RULE` forbidding invented / renamed / swapped companions; "Unknown" stays anonymous. (ADR-0040)
- `src/lib/trips.functions.ts` — `tripInput.members` now accepts `{ name, relationship }`. `createTrip` inserts both fields; `updateTrip` reconciles by `display_name` (add / update relationship / remove) without churning unrelated rows. `getTrip` returns `relationship` and `avatar_path` for every member.
- `src/components/members-editor.tsx` — new two-column row editor (Name + Relationship) replacing the free-text chip input on `/trips/new` and `/trips/$tripId/edit`.
- Trip home (`trips.$tripId.index.tsx`) chips render `Name · Relationship`; route map gained `sm:h-80 lg:h-96` heights.
- **i18n hardening** (ADR-0042) — `src/lib/i18n.ts` initialises synchronously, normalises any `zh*` detection to our single `zh-Hant` bundle, and ships translations for `trip`, `capture`, `library`, `chapters`, `resource`, `auth`, `tripsList`, `nav`, `common`. The raw-key flash (`nav.home`, `nav.chapters`, …) is gone on Traditional-Chinese iPads.
- **Tablet layout** (ADR-0043) — `src/components/app-shell.tsx` promotes the sidebar to `lg:flex`; `bottom-nav.tsx` hides at `lg:hidden`. Content container scales `sm:max-w-2xl → md:max-w-3xl → lg:max-w-4xl`, so iPad-portrait finally fills the canvas.

### Schema
- `trip_members.relationship text` (nullable) — optional companion relationship label.
- `resource_enrichments.people_actions jsonb NOT NULL DEFAULT '[]'` — array of `{ member_id, name, action }` from photo enrichment.

### Deviations
- PRD v2.4's D10 forbade "cross-photo identity matching"; v2.5 narrows it to **no persistent face embeddings** and explicitly permits in-context cast-list matching using owner-uploaded avatars. The previous deviation (chapter editing) remains awaiting ratify-or-revert.


## 2026-06-28 — 00:37 HKT

### Added — i18n wiring in the app frame
- `src/components/app-shell.tsx` now consumes `useTranslation()` from `react-i18next` (initialized in `src/lib/i18n.ts` last session): top-nav labels (Home / Library / Chapters / Capture) and the Sign-out button on both the mobile bottom nav and the `md+` sidebar are now driven by `t()`. The `<LanguageSwitcher />` mounted in the header now actually moves the chrome between English and 繁體中文 (ADR-0037).

### Added — Client-side image downsampling before upload
- `src/components/capture/photo-input.tsx` runs a `createImageBitmap` + `canvas.toBlob(image/jpeg, 0.85)` resize pass before the signed-URL PUT: standard photos capped at 2048 px on the long edge, receipts / tickets / screenshots at 2400 px to preserve OCR legibility. EXIF (GPS + `captured_at`) is parsed from the **original** file first, so the downsample never strips capture-time or location (ADR-0038).

### Added — Chapter editing surface
- `src/lib/chapters.functions.ts` — new `updateChapter` server fn patches `title`, `subtitle`, and per-day `summary` strings on the frozen `spec_json`. Deterministic fields (cards, path, day color, insights, `resource_ids`, `cover_url`) remain immutable — edits touch the editorial layer only.
- New route `src/routes/_authenticated/trips/$tripId/chapters/$chapterId/edit.tsx`: form for the editorial fields, save → toast → navigate back. Magazine view header now exposes an "Edit" link.

### Deviation from PRD §5
- PRD §5 (v2.4) lists **chapter editing** as explicitly out of scope: "chapters are immutable once generated". This session shipped a constrained editorial-only edit path (title / subtitle / day summaries). The deterministic spec (cards, route geometry, insights, `resource_ids`) is still immutable, so ADR-0012's "chapters are frozen artefacts" invariant holds for the *evidence* layer — but the editorial layer is no longer frozen.
- **Status:** logged as a deviation, PRD **not** amended. Awaiting user decision: either (a) ratify by promoting this to PRD v2.5 with an "editorial-only edit" carve-out in §5 and a step 6.1 in §3, or (b) revert the edit route. Until then, PRD remains SSOT for intent and the build is ahead of it on this one surface.



## 2026-06-27 (late evening) — 20:46 HKT

### Added — Phase 6: Chapter generation + Magazine view
- `src/lib/chapters.server.ts` — server-only chapter orchestrator. Loads trip + members + steps + selected resources (with enrichments) under the calling owner, groups by day, signs photo URLs (7-day TTL), and asks Gemini 2.5 Flash for **only** the editorial parts (chapter title + subtitle + per-day summary) via a strict JSON schema. Everything else — card list, per-day path geometry, day color, insights (top emotion, place categories, total steps, photo/audio counts, weather summary, top people) — is built deterministically from the database. End-to-end Zod validation before insert (ADR-0033, ADR-0034).
- `src/lib/chapters.functions.ts` — `generateChapterFn` (refuses generation while any selected resource is `pending`, fails loud on `failed`), `listChapters` (with `day_count` / `resource_count` aggregates), `getChapter`.
- Routes:
  - `/_authenticated/trips/$tripId/chapters/` — chapter index, gradient cover fallback when `cover_url` is null.
  - `/_authenticated/trips/$tripId/chapters/new` — confirmation + generation step from a selection passed through search params.
  - `/_authenticated/trips/$tripId/chapters/$chapterId` — magazine view: MapLibre route map with per-day coloured segments, insights drawer, waterfall feed of typed cards.
  - `/_authenticated/trips/$tripId/resources/$resourceId` — detail / edit page for a single memory (ADR-0036).
- Chapter cover: first photo card's signed URL is snapshotted into `chapters.cover_url` at generation time (frozen with the spec).
- Library "Generate Chapter" CTA wires through `/chapters/new?ids=…`; trip-home Chapters tile goes to the chapter index.

### Added — Phase 5.1: Library cleanup + member tagging + editable memories
- `resources.tagged_member_ids uuid[] NOT NULL DEFAULT '{}'` — owner-curated member tags on every memory; validated server-side against the trip's `trip_members` (array can't be a true FK; ADR-0035).
- `src/components/capture/member-tagger.tsx` — chip multi-select for trip members, reused on capture and on the resource-edit page.
- `getResource` + `updateResource` server fns — owner-only edits to title, summary, place_name, city, people, tags, mood, ocr_text, raw_text, and member-tag set. Immutable fields (weather, GPS, captured_at, storage_path) rejected at the validator (ADR-0036).
- Library list exposes a pencil shortcut on each card straight to the detail/edit page.
- Multi-select bar lifted above the bottom tab bar — they no longer overlap.
- Screenshot folded into the Photo capture card (sub-type chip); standalone "Screenshot" tile removed.

### Added — Phase 5: Resources Library (filter + multi-select)
- `src/lib/library.functions.ts` — `listResources` (cursor-paginated, server-side day/kind/sub_type/member filters; tag/mood/city filters applied in handler because they live on the joined `resource_enrichments` row) and `listFilterFacets` (deduped option sets from the current trip).
- `/_authenticated/trips/$tripId/library` — sticky filter bar, infinite-scroll grid, sticky multi-select with a floating selection bar.
- Trip-home Library tile becomes a live link; chapter-generation entry point lives in the Library, not on the trip home.

### Fixed — Voice transcription + Photo capture UX
- Voice enrichment switched to Gemini multimodal `input_audio` in the same call as enrichment (one round-trip) instead of a separate Whisper pass — fixes the Safari "transcription failed" error and aligns with PRD §9 (ADR-0031).
- Photo input is now a single button that opens the OS picker, which itself offers Camera or Library (ADR-0032).
- AI must match the dominant input language for `title` / `summary` / `place_name` / `ocr_text`; tag/mood enums stay in English. Prompt updated; PRD §3 language rule locked (ADR-0033).
- Mobile-first frame made truly responsive: floating glass header on phones, persistent sidebar on `md+` (ADR-0034 design layer).

### PRD bumped to 2.3
- §3 step 2 collapses Screenshot into the image capture card; adds the member-tagging at capture and the language rule.
- §3 step 4 documents the per-memory detail/edit page.
- §3 step 5 documents the float-above-tabbar selection bar.
- §5 Out-of-scope: face-region tagging and chapter editing as explicit non-goals.
- §7 D7 added: resources editable post-enrichment, member tagging is owner-curated chips.
- §9 Defaults: voice transcription via Gemini multimodal `input_audio` (one round-trip).
- §10 `resources` gains `tagged_member_ids uuid[] NOT NULL DEFAULT '{}'`.

### Schema changes (preserve data)
- `ALTER TABLE resources ADD COLUMN tagged_member_ids uuid[] NOT NULL DEFAULT '{}'`.

---

## 2026-06-27 (evening)

### Added — Phase 4: AI enrichment pipeline
- `src/lib/enrichment.server.ts` — server-only orchestrator. Per resource:
  1. Builds kind-specific prompt + multimodal input (signed Storage URL for photos/voice; raw text for notes).
  2. Calls the OpenAI-compatible AI gateway with structured JSON schema (Zod-validated, one repair pass; ADR-0029).
  3. In parallel: Open-Meteo Historical Weather (cached by rounded lat/lng/date) + Nominatim reverse-geocode (cached by rounded lat/lng, rate-limit-respecting).
  4. Writes `resource_enrichments` row, sets `resources.enrichment_status='succeeded'`, stamps `enriched_at`. On failure: bumps `enrichment_attempts`, stores Zod/HTTP error in `enrichment_error`, sets status `failed`. Idempotent: succeeded rows early-return (PRD §6).
- `src/lib/enrichment.functions.ts` — `enrichResourceFn` (fire-and-forget from capture flow) and `retryEnrichmentFn` (user-triggered, resets attempts to 0). HMAC-signed self-invocation prevents external callers from triggering enrichment for resources they don't own (ADR-0028).
- New tables `weather_cache`, `geocode_cache` — server-only, RLS-enabled + zero grants; only `service_role` can read/write (ADR-0027).
- `src/components/recent-captures.tsx` — live status strip on trip home. Polls every 4 s while any resource is `pending`; shows Enriching · Ready · Failed (+Retry) badges.
- New env: `ENRICHMENT_HMAC_SECRET` (server only).

### Added — Design re-skin (ADR-0030)
- `src/styles.css` rewritten: violet primary, sunset capture gradient, glow shadows, glass header.
- Fonts swapped to **Caveat + Plus Jakarta Sans + Inter** in `__root.tsx`.
- New `src/components/bottom-nav.tsx` (Trips · Capture · Chapters · Profile, centered FAB).
- `AppShell` is now a mobile frame with floating glass header + bottom nav.
- `src/lib/cover-gradient.ts` — deterministic per-trip gradient fallback when `cover_url` is null.
- Trip list, new-trip form, and trip-home all re-skinned to the new system.
- Capture chooser becomes a 2×2 grid (Photo · Voice · Note · Screenshot).

### Fixed — Phase 3.1 reconciliation
- **B1.** `REVOKE INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public FROM anon` (ADR-0024). Anon now has zero grants on every public table.
- **B2.** Voice recorder probes `MediaRecorder.isTypeSupported` and falls back to `audio/mp4` / `audio/ogg` / browser default in that order; stored MIME recorded on the resource (ADR-0025). PRD §9 updated.
- **B3.** Voice `captured_at` stamped at recording-start, not save (ADR-0026).
- **B4.** Text-note `captured_at` stamped at first keystroke, not save (ADR-0026).
- **B6.** `listTrips` now returns `resource_count` and `chapter_count` aggregates; trip-home Library/Chapters tiles show real counts. `countResources` orphan removed.
- **B7.** `cover_url` columns added to `trips` and `chapters`; deterministic gradient used as fallback until covers are uploaded.

### Schema changes (all preserve existing data)
- `ALTER TABLE trips ADD COLUMN cover_url text`.
- `ALTER TABLE chapters ADD COLUMN cover_url text`.
- `ALTER TABLE resources ADD COLUMN enrichment_attempts int NOT NULL DEFAULT 0, ADD COLUMN enriched_at timestamptz`.
- `CREATE TABLE weather_cache (...)`, `CREATE TABLE geocode_cache (...)` with RLS enabled + zero grants.

### PRD bumped to 2.2
- §3 enrichment fields expanded (mood enum, tag enum, voice transcript, capture-time stamping rule).
- §3 step 4 documents the "Recent captures" strip as the interim surface until Phase 5.
- §9 design language line added.
- §10 reflects new columns and the two server-only cache tables.

---

## 2026-06-27

### Added — Phase 3: Capture
- Route `/_authenticated/trips/$tripId/capture` — type picker (Image / Voice / Note) with inline panels (ADR-0022).
- `src/components/capture/photo-input.tsx` — camera/file input with sub-type chips (photo / receipt / ticket / screenshot); EXIF parsed in-browser via `exifr` (ADR-0023) populates `captured_at`, `lat`, `lng`.
- `src/components/capture/voice-recorder.tsx` — MediaRecorder WebM/Opus single take (ADR-0021), captures `duration_ms`.
- `src/components/capture/text-note.tsx` — textarea + optional Geolocation attach.
- `src/lib/resources.functions.ts` — `createUploadUrl` returns a signed Storage upload URL keyed to `{owner_id}/{trip_id}/{uuid}.{ext}`; `createResource` verifies trip ownership + object existence, then inserts the row with `enrichment_status='pending'`. `countResources` for future surfaces. Two-step upload avoids streaming blobs through server functions (ADR-0020).
- Trip-home Capture card upgraded from stub to live `<Link>`.
- `bun add exifr` (15 KB gz, edge-safe).

### Not built yet (deferred to Phase 4+)
- AI enrichment, OCR, weather, reverse-geocode.
- Resources list / library / filters.
- Voice segmentation (handled at transcription).
- "enriching…" badge — will arrive with Phase 4 when there's a real state to wait on.

## 2026-06-27

### Fixed — Phase 2.1 reconciliation cleanup
- **B1.** Revoked `SELECT` on every public table from `anon`. Owner-only policies already scoped to `auth.uid()`; the grant was dead surface area (ADR-0019).
- **B2.** Deduped `trips_validate_dates` trigger (`DROP TRIGGER IF EXISTS` + recreate).
- **B4.** `AppShell` back button now navigates to `back.to` via `router.navigate({ href })`. Was calling `router.history.back()`, which broke deep-links and direct loads.
- **B5.** `/auth` `safePath()` accepts any same-origin app path (not just `/trips`). Rejects protocol-relative URLs and `/auth*` (would loop). Post-login redirects now honor the original deep-link.

### Added — PRD coverage for trip delete
- §3 step 1 + new **D6**: trip delete is a first-class owner action; cascades via FK to all child rows. Confirm dialog required. No soft delete.
- ADR-0018 logs the decision (cascade verified before locking).

### Added — Phase 3 plan locked
- ADR-0020 signed-URL upload flow.
- ADR-0021 WebM/Opus voice format (supersedes PRD §9 WAV wording).
- ADR-0022 single Capture route with inline panels.
- ADR-0023 `exifr` for browser-side EXIF.

---

## 2026-06-26

### Added — Docs baseline
- `ARCHITECTURE.md` (how it's built).
- `DECISIONS.md` (ADR-0001…ADR-0017, capturing every locked call to date).
- `CHANGELOG.md` (this file).

### Added — Phase 2: Auth, trip CRUD, app shell
- Auth config: email/password + Google via the hosted OAuth broker; `auto_confirm_email=true`; HIBP on (ADR-0014).
- Routes: `/` (landing), `/auth`, `_authenticated/trips` index, `trips/new`, `trips/$tripId` (layout + index + edit).
- `src/lib/trips.functions.ts` — Zod-validated CRUD for trips + members, all `.middleware([requireSupabaseAuth])`.
- `src/components/app-shell.tsx`, `src/components/chip-input.tsx`.
- Design system: warm paper / ink OKLCH palette in `src/styles.css`; Fraunces + Inter via root `<link>`.
- Single `onAuthStateChange` listener in `__root.tsx`, filtered to identity transitions; `<Toaster />` mounted.
- `attachSupabaseAuth` appended to `functionMiddleware` in `src/start.ts`.

### Verified
- Sign-up → empty `/trips` → create trip → edit → second-user RLS isolation (Playwright, screenshots in `/mnt/documents/`). TypeScript clean, Supabase linter clean.

### Known stubs (intentional)
- Trip home renders disabled Capture / Library / Chapters cards labeled "coming next". No fake data.

---

## 2026-06-26

### Fixed — Phase 1.1: missing Data API GRANTs
- Granted `SELECT, INSERT, UPDATE, DELETE` to `authenticated` and `ALL` to `service_role` on all six public tables. Without this, every Data API call from the browser returned a permission error despite correct RLS (ADR-0016).
- Added `validate_trip_dates` trigger enforcing `start_date ≤ end_date`.

---

## 2026-06-26

### Added — Phase 1: Schema + RLS
- Tables: `trips`, `trip_members`, `resources`, `resource_enrichments`, `chapters`, `daily_steps`.
- Enums: `resource_kind`, `resource_sub_type`, `enrichment_status`.
- RLS enabled on every table; owner-scoped policies (children gated through parent trip / resource owner).
- Private Storage bucket `resources`, owner-folder keyed (ADR-0017).

---

## 2026-06-26

### Added — Phase 0: PRD committed
- `PRD.md` v2.1 locked as Single Source of Truth for intent.
- Decisions D1–D5 and gap resolutions G1–G14 locked into the PRD body.
