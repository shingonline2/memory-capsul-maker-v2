# Decisions — Memory Capsul

One ADR per significant decision: the decision, the options rejected, the reason, the date. Append-only; supersede with a new entry rather than rewriting.

Dates are HKT (UTC+8).

---

## ADR-0001 — Backend: Supabase
**Date:** 2026-06-26
**Decision:** Use Supabase for Postgres, authentication, and private object storage.
**Rejected:** Firebase (no RLS-equivalent at the row level we need); custom Node API (we'd rebuild auth + RLS + storage signing).
**Why:** Owner-scoped data with cheap, declarative RLS; Storage signed URLs cover the private-bucket requirement; no infra to run.

## ADR-0002 — Framework: TanStack Start
**Date:** 2026-06-26
**Decision:** TanStack Start v1 on Cloudflare Workers.
**Rejected:** Next.js (heavier, conflicts with Worker target); plain SPA (loses SSR for the public landing/OG metadata).
**Why:** First-class server functions co-located with routes, typed routing, edge-friendly bundle.

## ADR-0003 — AI provider: OpenAI-compatible gateway (Gemini 2.5 Flash + GPT-4o-mini-transcribe)
**Date:** 2026-06-26
**Decision:** Route structured generation through an OpenAI-compatible AI gateway; use Gemini 2.5 Flash for enrichment + ChapterSpec and OpenAI mini-transcribe for voice.
**Rejected:** Direct OpenAI/Anthropic keys (extra secret + billing surface); on-device Whisper (mobile cost / battery).
**Why:** No user-managed key; structured-output support; one billing surface.

## ADR-0004 — Maps: MapLibre GL + MapTiler free tier
**Date:** 2026-06-26
**Decision:** MapLibre GL with MapTiler tiles (free key in `MAPTILER_KEY`).
**Rejected:** Google Maps Platform (originally proposed; billing surface + heavier SDK); Mapbox (paid tier needed for our volume).
**Why:** Free tier covers the demo, MapLibre is OSS, swap-friendly if MapTiler limits bite.

## ADR-0005 — Weather: Open-Meteo Historical API, server-cached
**Date:** 2026-06-26
**Decision:** Open-Meteo Historical Weather API at enrichment time, keyed cache by (round(lat), round(lng), date).
**Rejected:** OpenWeather / Visual Crossing (require keys + paid tiers for history).
**Why:** Free, no key, sufficient resolution for "what was the weather that day".

## ADR-0006 — Trip ownership: single owner, no sharing
**Date:** 2026-06-26
**Decision:** One `owner_id` per trip. Sharing, comments, multi-owner are out of scope.
**Rejected:** Multi-member auth from day one.
**Why:** PRD targets the solo returning traveler; collaboration would force invitations, roles, and conflict-resolution we don't need to validate the core loop.

## ADR-0007 — Trip members are free-text labels, not user accounts
**Date:** 2026-06-26
**Decision:** `trip_members.display_name` is plain text; AI fuzzy-matches extracted people against this roster.
**Rejected:** Linking members to `auth.users`.
**Why:** Consistent with ADR-0006; lets the user name companions without forcing them to sign up.

## ADR-0008 — Resources belong to exactly one trip, chosen at capture
**Date:** 2026-06-26
**Decision:** Hard FK `resources.trip_id`; trip is picked before capture.
**Rejected:** Loose pool with later assignment.
**Why:** Removes a class of "orphaned media" UX and lets the Library scope cleanly.

## ADR-0009 — No daily AI cap; throttle via in-flight semaphore (4/user)
**Date:** 2026-06-26
**Decision:** No per-day quota. Server-side concurrency limit of 4 enrichments/user smooths bursts.
**Rejected:** D3 alternative "5 generations/day".
**Why:** Demo path needs to ingest the whole trip in one go; concurrency cap protects upstreams without rate-limiting the user out of their own data.

## ADR-0010 — Chapter resource selection is manual multi-select
**Date:** 2026-06-26
**Decision:** Library multi-select drives chapter membership; selection is ephemeral per session.
**Rejected:** Auto-clustering by time/place.
**Why:** Auto-clustering hides the editorial intent that makes a chapter feel composed; manual selection is faster to ship and the artifact users actually want control over.

## ADR-0011 — Enrichment fires once on success; failures retry manually
**Date:** 2026-06-26
**Decision:** `enrichment_status` transitions pending → {succeeded|failed}; succeeded is frozen; failed shows "Enrichment unavailable" with a Retry button.
**Rejected:** Auto-retry-forever; allow user edits to enriched fields.
**Why:** Avoid silent loops and avoid drift between "AI said" and "user changed". Editing is out of scope (PRD §5).

## ADR-0012 — Chapters are immutable; render from frozen `spec_json`
**Date:** 2026-06-26
**Decision:** Generated chapters store the full `ChapterSpec` and the `resource_ids` snapshot. Chapter page never re-enriches or re-fetches weather.
**Rejected:** Live-render from current resource state.
**Why:** Deterministic shareable artifact; protects against later resource edits / deletes changing past chapters.

## ADR-0013 — No `profiles` table
**Date:** 2026-06-26
**Decision:** Identity is `auth.users.id` only; no parallel profiles row.
**Rejected:** Default scaffolded `profiles` table.
**Why:** PRD has no user-facing profile fields; a `profiles` row with one consumer is dead weight and a parallel-truth risk.

## ADR-0014 — Auth methods: email/password + Google (auto-confirm email on)
**Date:** 2026-06-26
**Decision:** Email/password and Google OAuth via the hosted OAuth broker. `auto_confirm_email=true`. HIBP password check on.
**Rejected:** Magic-link only; email verification gate before first sign-in.
**Why:** Demo path must be frictionless; PRD has no verification requirement. HIBP keeps the password floor sane.

## ADR-0015 — Authenticated subtree is `ssr: false`
**Date:** 2026-06-26
**Decision:** `_authenticated/route.tsx` opts out of SSR; gate runs client-side via `supabase.auth.getUser()`.
**Rejected:** SSR gate with cookie-based session.
**Why:** Supabase JS stores session in `localStorage`; SSR gating causes refresh loops and signed-in-flash on `/auth`. Public routes still SSR for OG/SEO.

## ADR-0016 — RLS + explicit GRANTs on every public table
**Date:** 2026-06-26
**Decision:** Every public table enables RLS and explicitly grants `SELECT/INSERT/UPDATE/DELETE` to `authenticated` and `ALL` to `service_role`. No `anon` grants — all policies scope to `auth.uid()`.
**Rejected:** Implicit grants (PostgREST default has none).
**Why:** Without GRANTs, the Data API returns permission errors even with correct RLS — this was the Phase 1 defect caught in reconciliation. Documenting it as a rule prevents recurrence.

## ADR-0017 — Storage bucket `resources` is private, owner-folder keyed
**Date:** 2026-06-26
**Decision:** Single private bucket; objects stored under `{owner_id}/...`; reads served via signed URLs.
**Rejected:** Public bucket with obscure URLs.
**Why:** GPS-bearing media is sensitive; obscurity is not access control.

## ADR-0018 — Trip delete is a first-class owner action (cascade)
**Date:** 2026-06-27
**Decision:** Owner can delete a trip from its home; FK `ON DELETE CASCADE` on `trip_members`, `resources`, `resource_enrichments`, `chapters`, `daily_steps` removes every child row. AlertDialog confirm. No soft delete, no undo.
**Rejected:** Soft delete with `deleted_at` (adds RLS complexity, no user need for restore); admin-only delete (single-owner app, owner is admin).
**Why:** Reconciliation flagged the Delete button shipped in Phase 2 without PRD coverage. Cascade was verified before locking. Matches single-owner model.

## ADR-0019 — Revoke `anon` SELECT on every public table
**Date:** 2026-06-27
**Decision:** Phase 2.1 migration `REVOKE SELECT ... FROM anon` on all six public tables. Future tables follow the same rule unless a permissive `TO anon` policy explicitly exists.
**Rejected:** Leave grant in place because RLS blocks rows anyway (defense-in-depth gap; widens Data-API surface beyond intent).
**Why:** Every policy scopes to `auth.uid()`; granting `anon` is dead surface that contradicts the PRD's owner-only intent. Aligns with the data-api-permission-denied guidance: grant only roles the policies allow.

## ADR-0020 — Captures upload via signed URL, not server-function body
**Date:** 2026-06-27
**Decision:** Phase 3 capture flow is a two-step round-trip: `createUploadUrl` server-fn returns a Supabase signed upload URL + canonical `storage_path`; client `PUT`s the blob direct to Storage; client then calls `createResource` with the path + metadata.
**Rejected:** Stream blob through `createServerFn` (Cloudflare Worker body limits ~100 MB, costs CPU on every upload, bloats React Query cache).
**Why:** Keeps large binary off the function path, preserves owner-folder key (`{owner_id}/{trip_id}/{uuid}.{ext}`), and lets us verify object existence with a HEAD before creating the row.

## ADR-0021 — Voice notes stored as WebM/Opus, not WAV
**Date:** 2026-06-27
**Decision:** MediaRecorder native format (`audio/webm;codecs=opus`). Updates PRD §9 ("Voice notes: WebM/Opus via MediaRecorder; format chosen for transcription compatibility").
**Rejected:** WAV (no native browser encoder, ~10× larger; would need a JS encoder bundle); MP3 (browser support uneven).
**Why:** Native MediaRecorder support, ~10× smaller storage, accepted directly by `openai/gpt-4o-mini-transcribe`. No encoder dependency.

## ADR-0022 — Single Capture route with inline panels
**Date:** 2026-06-27
**Decision:** One route `/_authenticated/trips/$tripId/capture` with a type-picker that swaps in inline panels per type, rather than five sibling routes.
**Rejected:** `/capture/photo`, `/capture/voice`, etc. (more files, more navigation friction on mobile).
**Why:** Matches the PRD's "one large Capture Memory button" intent; cheaper switching between types mid-thought.

## ADR-0023 — Read photo EXIF in the browser with `exifr`
**Date:** 2026-06-27
**Decision:** Use `exifr` (~15 KB gz) client-side to extract `captured_at`, lat, lng, timezone before upload.
**Rejected:** Parse EXIF server-side after upload (extra round-trip; Worker bundle bloat from larger parsers).
**Why:** Edge-safe, tiny, runs before the upload so we can store coordinates in the resource row immediately. Geolocation API fallback when EXIF missing.

## ADR-0024 — Revoke all `anon` DML grants (defense in depth)
**Date:** 2026-06-27
**Decision:** `REVOKE INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public FROM anon` (SELECT was already revoked in ADR-0019). All Data API writes require an authenticated JWT.
**Rejected:** Keep grants and rely solely on RLS. RLS would still block unauthenticated rows, but the grant surface invites future policy mistakes.
**Why:** Smallest blast radius; the app has no anonymous write path by design.

## ADR-0025 — Voice MIME fallback for Safari/iOS
**Date:** 2026-06-27
**Decision:** Recorder probes `MediaRecorder.isTypeSupported` and picks the first available of `audio/webm;codecs=opus` → `audio/mp4` (Safari) → `audio/ogg` → browser default. Stored MIME is recorded on the resource. Supersedes the strict WebM/Opus wording in ADR-0021.
**Rejected:** WebM-only (locks out iOS Safari, ~half the target audience); ship a JS encoder polyfill (bundle bloat, battery drain).
**Why:** The transcription model accepts MP4/AAC and Ogg; falling back keeps capture working on every mobile browser at zero cost.

## ADR-0026 — `captured_at` stamped at capture-start, not save
**Date:** 2026-06-27
**Decision:** Voice notes stamp `captured_at` when recording starts; text notes stamp on the first keystroke; photos use EXIF `DateTimeOriginal` (already capture-time). Save-time `Date.now()` is a last resort only when none of the above is available.
**Rejected:** Stamp at save (simpler, but distorts the ±10 min photo↔voice association window the Chapter page depends on).
**Why:** PRD §3 requires "weather and place at the moment of the memory". Save time can be minutes-to-hours later, breaking enrichment relevance and temporal ordering.

## ADR-0027 — Server-only cache tables for weather and reverse-geocode
**Date:** 2026-06-27
**Decision:** `weather_cache` and `geocode_cache` live in `public` with RLS enabled but **no policies and no role grants**. The enrichment worker reaches them via `service_role` only (bypasses RLS).
**Rejected:** Separate `cache` schema (extra plumbing, no security benefit beyond what zero-grant gives us); in-memory cache only (cold-start defeats the rate-limit protection Nominatim requires).
**Why:** Nominatim's 1 req/s policy and Open-Meteo's polite-use guidance both require persistent caching. Zero-grant + RLS-deny means even a leaked authenticated JWT cannot touch this data.

## ADR-0028 — Enrichment as fire-and-forget server function, idempotent + capped retries
**Date:** 2026-06-27
**Decision:** `enrichResourceFn` is invoked from the client immediately after `createResource` returns, without awaiting. It is also exposed as `retryEnrichmentFn` for the user-visible Retry button. The function early-returns when `enrichment_status='succeeded'`, increments `enrichment_attempts` on failure, and refuses further automatic retries past 3 attempts (manual retry always allowed).
**Rejected:** Postgres queue + cron worker (no scheduled-task primitive on the current stack without bringing pg_cron and extra ops); synchronous enrichment in the capture POST (blocks the user for 5–15 s, terrible on mobile).
**Why:** Matches PRD §6 "at most once on success; failure is retryable manually". Worker invocation is cheap on Cloudflare; the user sees an "Enriching…" chip update via polling on the Recent strip.

## ADR-0029 — Structured AI output: Zod schema + one repair pass
**Date:** 2026-06-27
**Decision:** Gemini 2.5 Flash is called with a JSON-schema response format derived from a Zod schema (`EnrichmentSchema`). If parsing or Zod validation fails, one repair call is made with the original output and the validation error inlined; second failure → `enrichment_status='failed'` with the Zod error stored in `enrichment_error`.
**Rejected:** Free-form parsing with regex/heuristics (brittle); multiple repair attempts (cost runaway, masks real schema problems).
**Why:** Cheap insurance against model drift; PRD §6 mandates structured-validated output with one repair retry.

## ADR-0030 — Design system re-skin: violet primary + sunset capture CTA, Caveat wordmark
**Date:** 2026-06-27
**Decision:** Replace the original neutral palette with violet primary `oklch(0.55 0.22 295)`, warm sunset gradient (`#FF8A5C → #FF5E8A → #B85CFF`) reserved exclusively for the Capture Memory CTA, and soft pastel surfaces. Typography: Caveat for the wordmark, Plus Jakarta Sans display, Inter body. Persistent bottom tab bar (Trips · Capture · Chapters · Profile) with a raised circular Capture FAB. Mobile-first frame with floating glass header.
**Rejected:** Keep the Fraunces/Inter neutral skin (functional but generic, doesn't say "memory keepsake"); pure gradient theme everywhere (capture CTA loses its visual weight when gradient is overused).
**Why:** Matches the user-provided mockups; the sunset gradient becomes a memorable "do the main action" signal precisely because nothing else uses it.

## ADR-0031 — Voice transcription via Gemini multimodal `input_audio`, not a separate Whisper pass
**Date:** 2026-06-27
**Decision:** Voice resources are enriched in a single Gemini 2.5 Flash call that accepts the audio blob as an `input_audio` content part. The transcript is emitted as the structured `ocr_text` field alongside title/summary/mood/etc. Supersedes the dual-call shape sketched in earlier Phase-4 notes (and the ADR-0003 implication that `openai/gpt-4o-mini-transcribe` would handle voice separately).
**Rejected:** Two-call pipeline (Whisper → Gemini): doubles latency and cost, and the Safari/iOS pipeline kept erroring on the intermediate hand-off. Browser-side Web Speech API: inconsistent across devices, no offline guarantees.
**Why:** One round-trip, one validated JSON schema, language preserved end-to-end. The Safari transcription failure the user hit goes away because there is no intermediate decode step.

## ADR-0032 — Single "Take or pick a photo" entry, OS chooses Camera vs Library
**Date:** 2026-06-27
**Decision:** Photo input is one button using `<input type="file" accept="image/*" capture="environment">`. iOS/Android show their native sheet (Camera / Photo Library / Files). No separate "Upload image" button.
**Rejected:** Two side-by-side buttons (Take Photo / Upload). Confused users because the desktop browser silently demotes `capture` to a file picker — both buttons did the same thing.
**Why:** Honest single affordance, identical code path everywhere, lets the OS deliver the right picker per device.

## ADR-0033 — Preserve original language end-to-end for user-authored fields
**Date:** 2026-06-27
**Decision:** Enrichment and chapter-authoring prompts instruct Gemini to write `title` / `summary` / `place_name` / `ocr_text` / chapter title / day summaries in the dominant language of the input (e.g. Traditional Chinese in → Traditional Chinese out). Tag and mood remain English enums (machine-readable, easy to filter).
**Rejected:** Always English (user complaint: "keep the original language of the memory"); always source language including enums (breaks filtering UI, breaks `z.enum`).
**Why:** Memories feel like the traveller's own voice; filters stay deterministic.

## ADR-0034 — Chapter generation: AI authors only the editorial layer
**Date:** 2026-06-27
**Decision:** `generateChapter` asks Gemini for **only** `title`, `subtitle`, and `daySummaries[]`. Cards, day path geometry, day colour palette (stable by day index), and insights (top emotion, place categories, total steps, photo/audio counts, weather summary, top people) are computed deterministically from the database rows. The final `ChapterSpec` is Zod-validated end-to-end before insert. `generateChapterFn` refuses to run while any selected resource is `pending` and errors loudly on `failed`.
**Rejected:** Ask the model for the full `ChapterSpec` (expensive, slower, drifts; one repair pass not enough for a 300-card spec); compose deterministically with no model at all (loses the prose that makes a chapter feel composed).
**Why:** Cheapest viable AI surface, no hallucinated facts, ChapterSpec stays a frozen artefact (ADR-0012). Pending/failed gate prevents half-enriched chapters.

## ADR-0035 — `resources.tagged_member_ids uuid[]` with server-side validation
**Date:** 2026-06-27
**Decision:** Owner-curated member tags live in a `uuid[]` column on `resources`, validated server-side against the parent trip's `trip_members` ids on every write. AI-detected names stay separate on `resource_enrichments.people`.
**Rejected:** Join table `resource_member_tags(resource_id, member_id)` (extra round-trip on every read, two more RLS policies, no current need for per-tag metadata); store member display names instead of ids (breaks when the user renames a member).
**Why:** One-row read for a memory tile, no FK on array elements but the server validator covers it, owner intent stays cleanly separable from model output (`enrichments.people`).

## ADR-0036 — Per-memory detail page is editable; chapters remain immutable
**Date:** 2026-06-27
**Decision:** Tapping any memory opens `/_authenticated/trips/$tripId/resources/$resourceId`. Owner can edit `title`, `summary`, `place_name`, `city`, `people`, `tags`, `mood`, `ocr_text` (voice transcript / OCR), `raw_text` (text notes), and the tagged-member set. `weather_json`, `captured_at`, `lat/lng`, `storage_path` are immutable. Edits affect future chapters only — previously generated chapters keep rendering from their frozen `spec_json`.
**Rejected:** Read-only detail page (user explicitly asked for edits); allow edits to weather/GPS too (breaks "what actually happened" provenance + would require re-running enrichment).
**Why:** Reconciles "memories are mine to refine" with ADR-0012's chapter immutability. Editing the upstream resource never mutates a published chapter.

## ADR-0037 — i18n via `react-i18next`, chrome-only, two locales
**Date:** 2026-06-28
**Decision:** Wire `react-i18next` into the app frame (`AppShell` nav + sign-out, `LanguageSwitcher` in the header) for `en` and `zh-Hant`. User-authored content (memories, OCR, transcripts) keeps its original language per ADR-0033; chapter editorial text follows the trip's `default_language` per ADR-0034. The app chrome is the only surface translated by the i18n layer.
**Rejected:** `next-intl` (not framework-native to TanStack Start); hand-rolled `t()` map (no plural / interpolation / locale negotiation, no DX); translating user content via the model on the fly (breaks provenance, blows AI budget, contradicts ADR-0033).
**Why:** Splits the three language concerns cleanly — chrome (i18next), user content (preserve), chapter prose (trip default) — without overlapping responsibilities.

## ADR-0038 — Client-side image downsample before upload
**Date:** 2026-06-28
**Decision:** Photo capture downsamples in the browser via `createImageBitmap` + `canvas.toBlob('image/jpeg', 0.85)` to 2048 px (photos) or 2400 px (receipts / tickets / screenshots) on the long edge before the Storage PUT. EXIF is parsed from the original blob first so `captured_at` and GPS survive.
**Rejected:** Upload originals and resize server-side (doubles bandwidth, slower enrichment, Worker memory pressure on a 12 MP iPhone HEIC); skip resize entirely (Gemini multimodal latency + cost balloon on full-res photos with no quality gain at our card sizes); resize *before* reading EXIF (would silently destroy capture-time and GPS — the two fields the whole pipeline depends on).
**Why:** Cuts upload bytes ~5–10× and AI input tokens proportionally for free, while keeping the OCR-relevant pixel density on receipts and tickets.

## ADR-0039 — Chapter edit surface is editorial-only (deviation from PRD §5)
**Date:** 2026-06-28
**Decision:** Added `updateChapter` server fn + `/chapters/$chapterId/edit` route that patches only `title`, `subtitle`, and per-day `summary` on the frozen `spec_json`. Cards, path geometry, insights, `resource_ids`, and `cover_url` remain immutable.
**Rejected:** Full chapter regenerate-in-place (loses the editorial intent the user just typed, contradicts ADR-0012); no edit at all (matches PRD §5 but conflicts with the in-session ask to make chapter prose tweakable); allow editing the resource selection (would require re-running the deterministic layer and break the "what you generated is what you keep" guarantee).
**Why:** PRD §5 reads "chapters are immutable once generated". This build ships a narrower carve-out: the *evidence* layer (cards / route / insights) stays immutable, only the *editorial* layer is editable. **PRD not amended this session**; the deviation is logged in CHANGELOG awaiting user ratify-or-revert.




---

## ADR-0040 — Identity grounding via in-context cast list (server-side, no embeddings)
**Date:** 2026-06-28 HKT
**Status:** Accepted (PRD v2.5)
**Context:** Chapter prose was mixing up companions ("Dad" doing things "Son" did, etc.) because enrichment treated each photo as an isolated visual; no per-trip identity context was injected. The PRD v2.4 ban on "cross-photo matching" (D10) was a privacy-driven floor that, in practice, blocked the only mechanism that could keep names straight across a chapter.
**Decision:** Add `trip_members.relationship text` and `resource_enrichments.people_actions jsonb` (default `[]`). For **photo** enrichment, `loadTripContext(tripId)` fetches the roster (name + relationship + 7-day signed avatar URL, capped at `MAX_REFERENCE_AVATARS = 8`) and injects it before the memory image as a numbered **cast list**. Gemini is instructed to (a) match faces to the cast by name, (b) emit `people_actions[{ name, action }]` keyed back to those names — or `"Unknown"` for unmatched faces. The server then resolves `name → member_id` deterministically. Chapter generation reads `people_actions` + `tagged_member_ids` into its brief and is held to an `IDENTITY RULE`: never invent, rename, merge, or swap companions; "Unknown" faces stay anonymous. **No persistent face embeddings are stored**; matching is per-call, in-context.
**Rejected:**
- Persistent face embeddings (FaceNet / ArcFace) — bigger privacy surface, requires PII deletion plumbing, contradicts D10's spirit even after relaxing it.
- Client-side MediaPipe-only solution — locates faces but can't name them.
- Cross-trip identity carry-over — out of scope; cast list is per-trip.
**Why:** Keeps the privacy floor where it matters (no biometric template in the database), while giving the model the minimum context it needs to stop swapping people. The cap of 8 reference avatars per call bounds gateway payload size and latency.

## ADR-0041 — Per-kind enrichment language rule (photo → trip language; voice/text → input language)
**Date:** 2026-06-28 HKT
**Status:** Accepted (PRD v2.5)
**Context:** Mixed-language trips (e.g. an English-default trip with photos of Chinese signage) were producing chapter cards titled in Chinese because the v2.4 rule "preserve the input language" applied to photos too, fighting the chapter's own language.
**Decision:** Split the language rule by `resources.kind` inside `enrichment.server.ts#systemPrompt`:
- **photo** — `title` and `summary` MUST be in `trip.default_language`. `ocr_text` keeps the printed text's original language.
- **voice** — `title`, `summary`, and `ocr_text` (transcript) stay in the spoken language.
- **text** — `title` and `summary` stay in the note's input language.
Chapter prose continues to follow `trip.default_language` for every kind (ADR-0033 unchanged).
**Rejected:** Single global rule (creates the bug above); per-resource language override UI (too much chrome for a marginal benefit).
**Why:** Matches the user's intent: photos are a visual artefact whose narration belongs to the *chapter's* voice; voice/text are linguistic artefacts whose narration belongs to the *speaker's* voice.

## ADR-0042 — Sync i18n bootstrap + `zh-*` → `zh-Hant` normalisation
**Date:** 2026-06-28 HKT
**Status:** Accepted
**Context:** Hydration flashed raw keys (`nav.home`, `nav.chapters`, etc.) when the detector resolved a `zh-TW`/`zh-HK` user before resources bound, and `load: 'currentOnly'` then refused the unknown locale.
**Decision:** Init `i18n` with `initImmediate: false`, `react.useSuspense: false`, `returnNull: false`, and a `convertDetectedLanguage` callback that maps any `zh*` to our single `zh-Hant` bundle. Translation keys backfilled across `trip`, `capture`, `library`, `chapters`, `resource`, `auth`, `tripsList`, `nav`, and `common`.
**Rejected:** Loading all locales lazily over the network (still flashes); shipping both `zh-Hant` and `zh-Hans` (we only author 繁體).
**Why:** First paint must already speak the user's language; missing keys must fall back to the key string in dev, not blank UI.

## ADR-0043 — Tablet breakpoint promoted from `md:` (768 px) to `lg:` (1024 px)
**Date:** 2026-06-28 HKT
**Status:** Accepted
**Context:** On iPad-portrait (768–1023 px) the sidebar was already active but the content column stayed `max-w-xl`, so the right half of the viewport was empty.
**Decision:** Sidebar gates on `lg:flex`; bottom nav hides at `lg:hidden`. Main content container scales `sm:max-w-2xl → md:max-w-3xl → lg:max-w-4xl`. Tablets stay in the touch-first single-column layout but use the full canvas.
**Rejected:** Keep `md:` and widen the content (sidebar then crowds the column on real iPad-portrait); a third "tablet" mode (extra code, no UX win).
**Why:** Sidebar belongs to mouse-and-keyboard surfaces; tablets keep the bottom nav but get the desktop's breathing room.

## ADR-0044 — Trip cover lives in `trips.cover_url` as a Storage path, signed on read
**Date:** 2026-06-28 23:25 HKT
**Status:** Accepted (build); PRD ratification pending (see CHANGELOG 2026-06-28 23:25).
**Context:** The trip card has shown a deterministic gradient since the design re-skin (ADR-0030) because nothing wrote `trips.cover_url`. Users want their own photo as the cover, picked from a memory they already captured. The memory's image is in the private `resources` bucket — public URLs are not an option.
**Decision:** Reuse the existing nullable `trips.cover_url text` column with two accepted shapes:
1. `http(s)://…` — used as-is (legacy / external).
2. A Storage object path inside the `resources` bucket — signed to a 24h URL at read by `signCover(ctx, raw)` in `trips.functions.ts`. Both `listTrips` and `getTrip` apply the helper before returning.
A new `setTripCover({ trip_id, resource_id })` server fn verifies (a) the trip is the caller's via the RLS-scoped `supabase` client, (b) the resource belongs to that trip, (c) the resource is `kind = 'photo'`, then writes the resource's `storage_path` to `trips.cover_url`. The "Set as cover" affordance lives on the photo-memory detail page.
**Rejected:**
- Persist a long-lived public URL — would require moving the photo to a public bucket or generating an unbounded signed URL; either weakens the privacy floor (PRD G14).
- Duplicate the image into a `covers/` folder — violates SSOT; deletes/edits of the source photo would not propagate.
- Pre-sign at write time and store the signed URL — signed URLs expire; we'd be writing rot to the DB.
**Why:** One authoritative home (`trips.cover_url` = the path), one place that signs (`signCover` on every read). The photo stays in its private bucket; the cover is just a pointer. 24h TTL trades cache-friendliness against signed-URL freshness; the trip list re-queries on `router.invalidate()` after auth or any mutation so users effectively never see a stale URL.

## ADR-0045 — Trip-home members list collapses on mobile
**Date:** 2026-06-28 23:25 HKT
**Status:** Accepted
**Context:** Trips with 5+ companions pushed the Capture CTA below the fold on a phone. Names + relationship chips are reference info, not a primary action.
**Decision:** Wrap the members chip row in shadcn `Collapsible`. Default state: closed on `< md`, open on `md+`. Header shows "Companions · N" with a chevron and acts as the trigger.
**Rejected:** Always-collapsed everywhere (desktop loses a glanceable roster); horizontal scroll (poor accessibility on touch); pagination (overkill for ≤20 members).
**Why:** Mobile-first hierarchy — the Capture CTA must stay above the fold. Desktop has room, so it stays expanded.

## ADR-0046 — Synchronous i18n bootstrap is `initAsync: false` (supersedes ADR-0042 on the knob, not the intent)
**Date:** 2026-06-28 23:25 HKT
**Status:** Accepted; supersedes the `initImmediate` half of ADR-0042.
**Context:** ADR-0042 set `initImmediate: false` to make first paint already-translated. It didn't — users still saw `nav.home / nav.library / nav.chapters` flashes on a fresh load with `zh-Hant` selected. Reading i18next v23's source: `initImmediate` only short-circuits the `setTimeout(0, …)` that defers the `initialized` event; resources still bind asynchronously. The real synchronous-bootstrap flag is `initAsync: false`.
**Decision:** Set `initAsync: false` in `src/lib/i18n.ts`. Keep `react.useSuspense: false` and the `zh-*` → `zh-Hant` normaliser from ADR-0042. Keep all translation bundles inlined (no network).
**Rejected:** Wrapping the app in `<Suspense>` for the i18n init promise (visible flash of nothing on slow hydration); injecting the translation JSON via SSR (we'd ship both locales to every user).
**Why:** Inline resources + `initAsync: false` = the i18next instance is fully bound *before* React mounts, so the first render already has translations. ADR-0042's diagnosis was right; the fix targeted the wrong flag.

## ADR-0047 — Synchronous i18n without `i18next-browser-languagedetector` (supersedes ADR-0046)
**Date:** 2026-06-30 22:09 HKT
**Status:** Accepted; supersedes ADR-0046 and the detector half of ADR-0042.
**Context:** Even with `initAsync: false`, `nav.home`-style raw keys still flashed on hard refresh. Root cause: `i18next-browser-languagedetector` runs a *second* resolution step (its own async `detect()` chain over `localStorage` + `navigator`) that races React's first paint. The detector also gave us no single source of truth — both the detector cache and our own writes touched `mc.lang`, and a `convertDetectedLanguage` hook hid the normalisation step from any other caller.
**Decision:** Drop the detector entirely. `src/lib/i18n.ts` reads `localStorage["mc.lang"]` synchronously, normalises (`zh*` → `zh-Hant`, else `en`), and passes the result as `lng` to `i18n.init` *before* React mounts. Export `setAppLanguage(code)` as the SSOT mutator — it writes localStorage, calls `i18n.changeLanguage`, and mirrors `document.documentElement.lang`. `AppShell` and `LanguageSwitcher` use it; nothing else writes the key.
**Rejected:** Keep the detector and gate render on `Suspense` (visible blank flash); SSR the language (we'd ship both locales per request).
**Why:** The detector existed to auto-pick `zh-Hant` for `zh-*` navigators on first visit. The trade: brand-new visitors land on `en` and pick `繁體中文` from the switcher once — that one tap is cheaper than the every-visit flash bug, and it makes the persistence model a single key with a single writer.

## ADR-0048 — Enrichment fails loud (no silent gateway retries)
**Date:** 2026-06-30 22:09 HKT
**Status:** Accepted; supersedes the transient-retry half of the Phase 11 enrichment patch.
**Context:** Phase 11 added `RETRY_DELAYS_MS = [800, 2000, 5000]` exponential backoff on 5xx/429 in `enrichment.server.ts`. The user fed back: silent retries hid root causes — a 524 from an oversized photo, an invalid model name, an overloaded upstream — all surfaced as "took a while, eventually failed." That violates Project Knowledge ("never fake success, never hide the real error") and PRD §6 (manual Retry on failure).
**Decision:** One call to the AI Gateway. On non-OK, throw `AI Gateway <status>: <reason snippet>` with a targeted hint for `524` ("upstream Gemini timed out — image likely too large or model overloaded; tap Retry") and `429` ("rate limited"). Keep the one schema-repair retry — that's a deterministic correction with a new prompt, not a transient retry. The resource detail's Retry button (Phase 4) remains the only retry surface, and it is user-initiated.
**Rejected:** A single 1-shot retry (still hides the cause from the user); circuit-breaker queue (overkill, no observability gain).
**Why:** A loud, attributable failure with a real status code and reason is more useful than a "try harder" loop. Retries belong to the human deciding "is this worth waiting on?"

## ADR-0049 — Chapters are editor-mutable, AI-immutable (PRD v2.6)
**Date:** 2026-06-30 22:09 HKT
**Status:** Accepted; ratifies Phase 11's chapter-edit route and narrows PRD §5 + G12.
**Context:** PRD v2.5 §5 listed "chapter editing" as out-of-scope and G12 declared chapters immutable, but Phase 11 already shipped `trips.$tripId.chapters.$chapterId.edit.tsx` to let owners tweak headings post-generation. Drift between SSOT and code.
**Decision:** Bump PRD to v2.6: editorial fields (title, subtitle, per-day summary, per-card title/summary) ARE owner-editable; the AI is never re-invoked on an existing chapter. "Immutable" now means "AI-immutable" — the generated spec text is the user's to refine, but the system will not regenerate it.
**Rejected:** Revert the edit route (loses real value users already rely on); allow AI re-generation (re-spends credits per edit and erases the user's manual tweaks).
**Why:** The PRD must match what we build. The original "immutable" intent was about *credits and consistency* — we keep that by forbidding re-invocation while letting humans polish prose.

## ADR-0050 — Header-level route actions go through `AppShell.headerAction`
**Date:** 2026-06-30 22:09 HKT
**Status:** Accepted; codified as PRD D11.
**Context:** Chapter detail rendered its Edit pill `absolute right-4 top-4 z-10` inside the hero. AppShell's mobile `⋯` menu sits at the same corner with `z-20`. Result: Edit was completely covered on every phone — invisible and untappable.
**Decision:** `AppShell` exposes an optional `headerAction?: ReactNode` rendered next to the `⋯` menu on mobile and next to the Back pill on desktop. Routes that need a top-right action pass it in instead of absolutely positioning their own button. PRD D11 makes the rule explicit.
**Rejected:** Bump the route pill to `z-30` (papers over the stacking bug, the next overlay reintroduces it); move Edit into the `⋯` menu (extra tap, hidden behind a generic icon).
**Why:** One header, one slot, one stacking context. Routes don't compete for the same screen real estate any more.
