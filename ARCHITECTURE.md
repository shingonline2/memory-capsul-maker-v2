# Architecture — Memory Capsul

Status: living document. Authoritative home for *how* the system is built. PRD owns intent; this owns shape.
Last reconciled: 2026-06-28 23:25 HKT.

---

## 1. Stack

- **Framework:** TanStack Start v1 (React 19, Vite 7). SSR on by default; the authenticated subtree opts out (`ssr: false`) because Supabase sessions live in `localStorage`.
- **Runtime:** Cloudflare Workers (edge) with `nodejs_compat`.
- **Backend:** Supabase — Postgres + Auth + Storage. No Edge Functions for app-internal logic; server work runs in `createServerFn` handlers co-located with the app.
- **AI:** OpenAI-compatible AI gateway — `google/gemini-2.5-flash` for both **enrichment** (multimodal: image / `input_audio` / text, structured JSON) and **chapter authoring** (title + subtitle + per-day summaries only; everything else built deterministically — ADR-0031, ADR-0034). Voice transcription is folded into the same enrichment call; no separate transcription model is wired anymore.
- **Maps:** MapLibre GL + OpenStreetMap raster tiles (free, attributed); MapTiler key is a drop-in upgrade. Live in Phase 6 on the chapter magazine view.
- **Weather:** Open-Meteo Historical Weather API, server-side cached in `weather_cache` (live).
- **Reverse geocode:** Nominatim, server-side, rate-limited, cached in `geocode_cache` (live).
- **Styling:** Tailwind v4 via `src/styles.css` (`@theme inline`), shadcn/ui primitives, violet primary + sunset Capture CTA gradient (ADR-0030), Caveat wordmark + Plus Jakarta Sans display + Inter body.

## 2. Module map

```text
src/
  routes/                          file-based routing; routeTree.gen.ts is auto-generated
    __root.tsx                     html shell, fonts (Caveat/Plus Jakarta Sans/Inter), Toaster, single onAuthStateChange listener
    index.tsx                      public landing
    auth.tsx                       public sign-in / sign-up (email + Google via hosted OAuth broker)
    _authenticated/
      route.tsx                    integration-managed gate (ssr:false → /auth)
      trips.index.tsx              owner's trip list (gradient covers via cover-gradient.ts)
      trips.new.tsx                create-trip form
      trips.$tripId.tsx            layout route (<Outlet />)
      trips.$tripId.index.tsx      trip home: header, Days strip, Capture CTA, Recent strip, Library/Chapters tiles (counts)
      trips.$tripId.edit.tsx       edit trip + members + delete (cascade)
      trips.$tripId.capture.tsx    capture page (type-picker + inline panels; Photo card carries the sub-type chip)
      trips.$tripId.library.tsx    Library: cursor-paginated grid, sticky filter bar, multi-select with floating selection bar
      trips.$tripId.resources.$resourceId.tsx   per-memory detail + edit (ADR-0036)
      trips.$tripId.chapters.index.tsx           chapter index (gradient fallback cover)
      trips.$tripId.chapters.new.tsx             confirm + generate from a passed-in selection
      trips.$tripId.chapters.$chapterId.tsx      magazine view: MapLibre route, insights drawer, waterfall feed
      trips.$tripId.chapters.$chapterId.edit.tsx editorial-only edit: title / subtitle / per-day summary (ADR-0039)
  lib/
    trips.functions.ts             createServerFn CRUD for trips + members; listTrips returns resource/chapter aggregates
    steps.functions.ts             daily_steps upsert/list
    resources.functions.ts         createUploadUrl + createResource + getResource + updateResource (member-tag validation; ADR-0035/0036)
    library.functions.ts           listResources (cursor, server-side filters) + listFilterFacets
    enrichment.functions.ts        enrichResourceFn (fire-and-forget), retryEnrichmentFn, listRecentResources
    enrichment.server.ts           server-only orchestrator: Gemini multimodal (image/audio/text) structured output + Open-Meteo + Nominatim, caches, Zod repair pass
    chapters.functions.ts          generateChapterFn (guards pending/failed) + listChapters + getChapter + updateChapter (editorial-only patch — ADR-0039)
    i18n.ts                        react-i18next init: en + zh-Hant; chrome-only (ADR-0037)
    chapters.server.ts             ChapterSpec orchestrator: deterministic cards/path/insights + Gemini editorial layer; Zod end-to-end (ADR-0034)
    cover-gradient.ts              deterministic per-id gradient fallback when cover_url is null
  components/
    app-shell.tsx                  responsive frame: floating glass header + bottom nav on mobile, sidebar on md+
    bottom-nav.tsx                 persistent tab bar (Trips · Capture · Chapters · Profile) with raised FAB
    chip-input.tsx                 free-text chips for cities/members
    recent-captures.tsx            trip-home strip; polls every 4s while any resource is pending; Retry button
    capture/
      photo-input.tsx              single OS-picker button (Camera or Library — ADR-0032), EXIF via exifr from original blob first, then client downsample to 2048/2400 px @ JPEG q0.85 (ADR-0038), sub-type chips (photo/receipt/ticket/screenshot)
    language-switcher.tsx          header dropdown bound to i18next (en / 繁體中文)
      voice-recorder.tsx           MediaRecorder with MIME fallback chain (ADR-0025); captured_at at record-start
      text-note.tsx                textarea + optional Geolocation; captured_at at first keystroke
      member-tagger.tsx            chip multi-select of trip_members; reused on capture and resource-edit
    ui/                            shadcn primitives
  integrations/
    supabase/{client,client.server,auth-middleware,auth-attacher,types}.ts   auto-generated; do not edit
  styles.css                       Tailwind v4 theme + violet/sunset tokens
  start.ts                         registers attachSupabaseAuth in functionMiddleware
  server.ts                        SSR entry with h3 500-normalization
```

## 3. Data flow

### 3.1 Auth
1. User hits public route → `/auth` form posts to `supabase.auth.signInWithPassword` or the hosted OAuth broker for Google sign-in.
2. Session persists in browser `localStorage` under the Supabase JS key.
3. `_authenticated/route.tsx` runs client-only `beforeLoad` → `supabase.auth.getUser()`; missing user → `redirect({ to: "/auth" })`.
4. Every `createServerFn` call: `attachSupabaseAuth` middleware (client) pulls the access token from `getSession()` and sets `Authorization: Bearer …`. `requireSupabaseAuth` (server) validates it and exposes `{ supabase, userId, claims }` on `context`.

### 3.2 Reads / writes
- Component / loader → `useServerFn(fn)` → `fn({ data })` → server fn → Supabase Data API as the user → RLS enforces ownership.
- TanStack Query owns cache; loaders use `context.queryClient.ensureQueryData(queryOptions)`, components read with `useSuspenseQuery`.
- `onAuthStateChange` in `__root.tsx` is filtered to `SIGNED_IN | SIGNED_OUT | USER_UPDATED`; calls `router.invalidate()` and (except on sign-out) `queryClient.invalidateQueries()`.

### 3.3 Capture → enrichment → chapter
```text
Capture page
  └─ createUploadUrl → PUT blob to Storage `resources` (private, {owner_id}/{trip_id}/{uuid}.{ext})
      └─ createResource (status=pending; captured_at stamped at capture-start, ADR-0026)
          └─ void enrichResourceFn(resourceId)   ← fire-and-forget; Worker keeps running after disconnect
              ├─ OpenAI-compatible AI gateway (gemini-2.5-flash, multimodal — image / input_audio / text — structured JSON, Zod-validated, 1 repair retry → ADR-0029, ADR-0031)
              │   └─ voice transcript is emitted as ocr_text in the same call; no separate Whisper hop
              ├─ Open-Meteo Historical  → weather_cache (lat-round, lng-round, date)
              ├─ Nominatim reverse-geo  → geocode_cache (lat-round, lng-round), polite UA + 1 rps respected
              └─ INSERT resource_enrichments; UPDATE resources.enrichment_status=succeeded, enriched_at=now()
                  on failure: bump enrichment_attempts, store error, status=failed (ADR-0028)

Trip home `Recent` strip polls listRecentResources every 4s while any row is pending.
Retry button → retryEnrichmentFn (resets status + attempts).

Library page: filter/multi-select → "Generate Chapter" → /chapters/new?ids=…
  └─ generateChapterFn (guards: every selected resource must be succeeded)
      └─ chapters.server.ts composes ChapterSpec:
          • cards / per-day path / day color / insights — deterministic from DB
          • title + subtitle + per-day summary — Gemini editorial layer (ADR-0034)
          • Zod end-to-end → INSERT chapters (spec_json + resource_ids + cover_url snapshot)

Resource detail page: owner-editable fields (title, summary, place_name, city,
people, tags, mood, ocr_text, raw_text, tagged_member_ids). Immutable: weather,
GPS, captured_at, storage_path. Past chapters unaffected (ADR-0036).

Chapter page: renders from frozen spec_json only. MapLibre + OSM raster tiles,
per-day coloured polylines, insights drawer, waterfall feed. Never re-enriches.
```

## 4. Database

Six user-facing tables + two server-only cache tables, all in `public`:

| Table | Owner gate | Notes |
|---|---|---|
| `trips` | `auth.uid() = owner_id` | `cities text[]`, `default_language text NOT NULL`, `cover_url` (either `http(s)://…` or a Storage path inside the `resources` bucket — signed on read by `signCover` in `trips.functions.ts`, ADR-0044), validated `start_date ≤ end_date` via trigger |
| `trip_members` | parent trip's `owner_id` | free-text labels; not auth users |
| `resources` | `auth.uid() = owner_id` | `kind ∈ {photo,voice,text}`, `sub_type ∈ {photo,receipt,ticket,screenshot,null}`, `enrichment_status ∈ {pending,succeeded,failed}`, `enrichment_attempts`, `enriched_at`, `tagged_member_ids uuid[] NOT NULL DEFAULT '{}'` validated against `trip_members.id` server-side (ADR-0035) |
| `resource_enrichments` | parent resource's `owner_id` | one row per resource, written by server only |
| `chapters` | `auth.uid() = owner_id` | immutable `spec_json jsonb`, `resource_ids uuid[]` snapshot, `cover_url` |
| `daily_steps` | parent trip's `owner_id` | PK `(trip_id, date)` |
| `weather_cache` | **none — RLS on, zero policies, zero grants** | server-only via `service_role` (ADR-0027) |
| `geocode_cache` | **none — RLS on, zero policies, zero grants** | server-only via `service_role` (ADR-0027) |

User-facing tables: `GRANT SELECT, INSERT, UPDATE, DELETE … TO authenticated; GRANT ALL … TO service_role;` Anon has zero grants on every public table (ADR-0019, ADR-0024). Storage bucket `resources` is private, owner-folder keyed, served via signed URLs at read time. All trip→child FKs are `ON DELETE CASCADE` (ADR-0018).

## 5. Cross-cutting choices

- **One owner per trip.** Members are labels, not accounts. Sharing is explicitly out of scope (PRD §5).
- **AI structured output only.** Zod at the boundary, one repair retry on schema mismatch, fail loud on second miss. No silent fallback to empty.
- **Enrichment is fire-once on success.** Failure is retryable; success is frozen. Chapter pages render from `spec_json` and never re-fetch upstream APIs.
- **Server-side enforcement everywhere.** Route auth is convenience; RLS is the gate. Validation lives in server fn `inputValidator`, not the form.
- **No `profiles` table.** PRD lists no profile fields; `auth.users.id` is the only identity surface.
- **No daily AI cap.** Smoothed by a server-side in-flight semaphore of 4/user.
- **`captured_at` is capture-time, not save-time.** EXIF for photos, recording-start for voice, first-keystroke for text (ADR-0026).
- **Mobile-first UI.** Mobile frame with floating glass header + bottom tab bar; sunset gradient reserved for the Capture CTA alone (ADR-0030).

## 6. Build phases

```text
0    PRD committed                                       ✅ shipped
1    Schema + RLS                                        ✅ shipped
1.1  GRANTs + start_date ≤ end_date trigger              ✅ shipped
2    Auth + trip CRUD + app shell                        ✅ shipped
2.1  Reconciliation cleanup (anon revoke, dedupe, nav)   ✅ shipped
3    Capture page (photo / voice / text / screenshot)    ✅ shipped
3.1  Capture reconciliation (anon DML revoke,            ✅ shipped
     iOS MIME fallback, capture-time stamping, counts,
     cover_url columns)
A    Design re-skin (violet + sunset, Caveat wordmark)   ✅ shipped
4    AI enrichment pipeline                              ✅ shipped
5    Resources Library (filter + multi-select)           ✅ shipped
5.1  Library cleanup, member tagging, editable memories  ✅ shipped
     (resources.tagged_member_ids, member-tagger,
     getResource/updateResource, selection-bar lift,
     Screenshot folded into Photo)
6    Chapter generation + Magazine view + MapLibre       ✅ shipped
     (chapters.server.ts ChapterSpec orchestrator,
     editorial AI layer, immutable spec_json,
     per-day coloured route, insights drawer)
6.1  Chapter editorial-only edit + i18n chrome +        ⚠️ shipped, deviates from PRD §5
     client image downsample                              (awaiting ratify-or-revert; see CHANGELOG 2026-06-28 00:37)
10   Tablet fill, i18n hardening (initAsync:false),      ⚠️ trip-cover deviates from PRD §3 step 1
     trip cover from a memory, collapsible members,        (awaiting ratify; see CHANGELOG 2026-06-28 23:25)
     clickable Failed badge
9    Polish + tests                                      ⬜
```
