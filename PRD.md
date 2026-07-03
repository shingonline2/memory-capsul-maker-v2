# Memory Capsul — PRD (SSOT)

Version: 2.6 (locked)
Status: Source of Truth. Any feature not described here is out of scope. Any change to scope requires editing this file first.

---

## 1. User

Solo traveler returning from a trip with 50–300 mixed artifacts (photos, voice notes, text notes, screenshots, receipts/tickets) who wants to turn them into one revisitable, shareable chapter page per meaningful slice of the trip.

## 2. Problem

Raw trip media dies in the camera roll. There is no low-effort way to turn a mixed pile of photos, voice clips, and scraps into a coherent, browsable memory with map, timeline, and context (weather, place, people, mood) automatically restored.

## 3. User Journey

1. **Create a trip** — title, start/end dates, cities, free-text member names with optional **relationship label** (e.g. "Dad", "5-year-old son"). Trip carries a `default_language` (English or 繁體中文) that governs all chapter-authored prose. Members may also have a **profile photo** uploaded from the trip edit page; this is used as a per-trip face reference. Owner can edit or delete a trip from its home; delete cascades.
2. **Capture** — open the trip, tap the large "Capture Memory" button, pick a type:
   - **Photo / Receipt / Ticket / Screenshot** — single image capture card. A sub-type chip distinguishes them. Camera or photo-library picker (the OS chooses); OCR runs when sub-type ∈ {receipt, ticket, screenshot}.
   - **Voice note** — recorded in-app (WebM/Opus where the browser supports it; falls back to platform-native MIME — `audio/mp4` on Safari, `audio/ogg` otherwise — so iOS users aren't locked out).
   - **Text note** — textarea + optional GPS capture.
   - At capture time the owner may **tag trip members** present in the memory (chip multi-select sourced from `trip_members`). Tags are owner-curated and stored on `resources.tagged_member_ids`; AI-detected people names stay separate on `resource_enrichments.people` / `resource_enrichments.people_actions`.
   - For **photo** captures, the enrichment server passes the member roster (name + relationship + signed profile-photo URLs, capped at 8 references per call) to Gemini as an in-context **cast list**. Gemini matches faces in the memory against the cast and reports per-person actions in `resource_enrichments.people_actions[{ member_id, name, action }]`. Faces with no match are reported as `name: "Unknown"`, `member_id: null`. No face embeddings are stored; matching is in-context per call. The owner's `tagged_member_ids` remains the source of truth and is also passed in as a prior. MediaPipe Face Detector continues to locate faces client-side (when run) and write `resources.face_boxes_json` for downstream UI hit-testing.
3. **Auto-enrichment** — each resource is enriched once, server-side, with: title, short summary, detected place, city, people mentioned, **people_actions** (photo only — `{member_id?, name, action}` matched against the trip's cast list), category tags, mood, OCR text (when applicable, plus full voice transcript), and historical weather. `captured_at` is stamped at the moment of capture — EXIF time for photos, recording-start for voice, first-keystroke for text — not at save time. **Language rule (v2.5, split by kind)**:
   - **Photo** — `title` + `summary` written in the **trip's `default_language`** regardless of any visible text. `ocr_text` preserves the original language of the printed/visible text.
   - **Voice** — `title`, `summary`, and `ocr_text` (the transcript) preserve the language the traveler spoke.
   - **Text** — `title` + `summary` preserve the language of the note input.
   - Tag and mood enums always stay in English (they are app categories).
   - Chapter-authored text (chapter title / subtitle / day summary) always follows the **trip's `default_language`**, and is grounded by an **identity rule**: chapter prose may only name people from the trip's cast list (or describe "Unknown" faces anonymously).
4. **Memory detail** — tap any memory (from Library or Recent strip) to open its detail page: full media + all enriched fields. The owner can edit `title`, `summary`, `place_name`, `city`, `people`, `tags`, `mood`, `ocr_text` (voice transcript / OCR), `raw_text` (for text notes), and the member tag set. Weather, captured-at, GPS and storage_path are immutable.
5. **Resources Library** — filter by day / kind / sub-type / tag / mood / city / tagged-member; multi-select the resources that belong together; tap "Generate Chapter". Selection bar floats above the bottom tab bar — they never overlap.
6. **Chapter page** — dynamic per-day route map + waterfall magazine feed of mixed typed cards + insights drawer; tap a photo card to reveal its overlay (timestamp, place, weather, nearest voice-note transcript snippet within ±10 min same day).

## 4. Success Criteria

A live demo with ~20 real resources across ≥2 days shows:
- Map with per-day colored route segments and markers.
- Magazine feed with day dividers and all card types populated with real enriched data (real historical weather, real transcript on a voice card).
- Non-empty insights drawer (top emotion, place categories, step total, photo/audio counts, weather summary, top people).

## 5. Out of Scope

Multi-user collaboration, sharing, comments, **AI re-generation of chapter prose** (chapter editorial fields — title, subtitle, per-day summary, per-card title/summary — ARE editable by the owner; the AI is not re-invoked from the edit screen), video, offline mode, push notifications, payments, face *recognition across photos* (no cross-photo identity matching, no embeddings — only client-side face *detection* via MediaPipe to locate faces in a single photo, with identity supplied by the owner's chip tags), re-running enrichment on a succeeded resource (manual Retry only on failures).

## 6. Hard Constraints

- Mobile-first, fully responsive (tablet + desktop look intentional, not stretched-mobile).
- One traveler role per trip (the owner).
- Resources belong to exactly one trip, chosen at capture time.
- Per-resource enrichment runs at most once on success; failure is retryable manually.
- Historical weather and reverse-geocoding happen server-side at enrichment time only.
- The Chapter page never re-enriches resources or re-fetches weather; it renders from the frozen `ChapterSpec`.
- All AI input is validated and size-capped server-side.
- All AI output is structured (Zod-validated) with one repair retry on schema mismatch. AI Gateway calls **fail loud** — no silent transient-network retries; failures surface the real status + reason to the user, who taps Retry to re-run.
- Owner-only access enforced by RLS, not by app-route checks alone.
- No daily AI cap.

## 7. Decisions (locked)

- **D1.** A trip spans multiple days. Chapters render with day dividers on map and feed.
- **D2.** Step count is entered manually by the user per day (end of day) via the trip-home Days strip.
- **D3.** No daily generation cap.
- **D4.** Resources in a chapter are chosen manually by multi-select in the Library.
- **D5.** Enrichment failure → resource shows "Enrichment unavailable" + manual Retry; the resource remains usable with whatever metadata succeeded.
- **D6.** Trips are owner-deletable from the trip home. Deletion cascades through every child row via FK `ON DELETE CASCADE`. No soft delete, no undo, confirm dialog required.
- **D7.** Resources are editable post-enrichment; member-tagging is owner-curated chip selection. Chapter **editorial fields** (title, subtitle, per-day summary, per-card title/summary) are owner-editable from a dedicated chapter-edit screen; the AI is never re-invoked from that screen.
- **D8.** App chrome is bilingual (English + 繁體中文) via a global switcher in the AppShell header; choice persists in `localStorage["mc.lang"]` and is the SSOT for the active UI language. User content (captions, transcripts, OCR) is never translated — it stays in its original language.
- **D9.** Each trip carries a `default_language` (`en` | `zh-Hant`), set at creation and editable from trip-edit. Chapter generation forces chapter-authored text (title / subtitle / day summary / card summary) into the trip's `default_language`; per-resource enrichment fields are unaffected.
- **D10.** Face *detection* (not recognition) runs client-side via **MediaPipe Face Detector** on photo capture only. Detected bounding boxes are paired with the owner's chip-tagged members (left-to-right assignment when counts match) and stored on `resources.face_boxes_json`. Enrichment uses these as a "known people in this photo" prior. No face embeddings, no cross-photo identity matching.
- **D11.** Header-level route actions (e.g. chapter "Edit") render through `AppShell.headerAction`. Routes must not absolutely-position their own top-right buttons — that conflicts with the global `⋯` menu's stacking context.

## 8. Gap Resolutions (locked)

- **G1.** Trip members are free-text labels on the trip, not user accounts. One owner per trip.
- **G2.** Resources belong to exactly one trip, selected at capture time.
- **G3.** Screenshot is an image variant carrying `sub_type=screenshot`; shares the Photo capture card.
- **G4.** Photo / Receipt / Ticket / Screenshot share the camera/picker entry; a sub-type chip distinguishes them. OCR runs when sub-type ∈ {receipt, ticket, screenshot}.
- **G5.** Text notes capture device time and current GPS (with explicit skip). Mood/people/tags still run from text content.
- **G6.** "Generate Chapter" is disabled while any selected resource is still enriching, with a "N of M still processing" hint.
- **G7.** Historical weather provider: Open-Meteo Historical Weather API (free, no key), server-side, cached by (lat-round, lng-round, date).
- **G8.** Map tiles: **MapTiler vector tiles** via MapLibre GL using publishable `VITE_MAPTILER_API_KEY` (domain-restricted in the MapTiler dashboard). Reverse-geocode via Nominatim, server-side, with `User-Agent` header and per-host rate-limit cache.
- **G9.** `ChapterSpec` shape:
  ```
  ChapterSpec {
    title, subtitle,
    days: [{ date, summary, color, pathSegment: [[lat,lng], ...], cards: Card[] }],
    insights: { topEmotion, placeCategories[], stepsTotal, photoCount, audioCount, weatherSummary, topPeople[] }
  }
  Card = { kind, resourceId, title, summary, capturedAt, mediaUrl?, place?, weatherLabel?, mood?, tags?, ocrSnippet?, lat?, lng? }
  ```
- **G10.** Daily step counts entered via a sheet from the trip-home Days strip; stored in `daily_steps(trip_id, date, steps)`.
- **G11.** Library selections are ephemeral per session (URL search-param state). A generated chapter snapshots the selected resource ids.
- **G12.** Chapters are **editor-mutable, AI-immutable**: a chapter's spec text fields can be hand-edited by the owner from the chapter-edit screen, but the AI is never re-invoked on an existing chapter. Previously generated chapters remain openable from a Chapters tab on the trip.
- **G13.** People roster is free-text; server fuzzy-matches extracted names against `trip_members` and shows unknowns as raw text. Owner-curated member tags on a resource are authoritative when present.
- **G14.** Privacy: stored GPS is owner-only via RLS; storage bucket is private with signed URLs scoped to the owner.

## 9. Committed Defaults

- Backend: Supabase.
- AI: OpenAI-compatible AI gateway. Enrichment + chapter generation via `google/gemini-2.5-flash` with structured output. Voice transcription via Gemini multimodal `input_audio` in the same call as enrichment (one round-trip).
- Maps: MapLibre GL + MapTiler vector tiles (publishable `VITE_MAPTILER_API_KEY`, domain-restricted).
- Weather: Open-Meteo Historical Weather API.
- Reverse-geocoding: Nominatim, server-side, cached and rate-limited.
- UI language: app chrome bilingual (English + 繁體中文) via global switcher; user content preserves its original language; chapter-authored text follows the trip's `default_language`.
- Face detection: MediaPipe Face Detector (client-side, short-range, lazy-loaded WASM) on photo capture only — locates faces, never identifies them.
- Three primary pages: Capture, Library, Chapter; plus trip list, trip home, and per-memory detail/edit.
- Voice notes: WebM/Opus via MediaRecorder where supported; platform-native MIME fallback (`audio/mp4` on Safari, `audio/ogg` elsewhere).
- Visible "enriching…" state on every resource until enrichment resolves.
- Design language: violet primary (#7C3AED family) + warm sunset gradient hero CTA; soft white surfaces with diffused pastel shadows; rounded-2xl cards; persistent bottom tab bar (mobile) / sidebar (md+) with centered Capture FAB; Caveat hand-drawn wordmark + Plus Jakarta Sans display + Inter body.

## 10. Data Model (authoritative)

- `trips(id, owner_id, title, start_date, end_date, cities text[], cover_url, default_language text NOT NULL DEFAULT 'en' CHECK (default_language IN ('en','zh-Hant')), created_at)`
- `trip_members(id, trip_id, display_name, avatar_path text)`
- `resources(id, trip_id, owner_id, kind, sub_type, storage_path, captured_at, lat, lng, device_tz NOT NULL, raw_text, duration_ms, tagged_member_ids uuid[] NOT NULL DEFAULT '{}', face_boxes_json jsonb, enrichment_status, enrichment_error, enrichment_attempts int, enriched_at, created_at)`
  - `kind ∈ {photo, voice, text}`; `sub_type ∈ {photo, receipt, ticket, screenshot, null}`.
  - `enrichment_status ∈ {pending, succeeded, failed}`.
  - `tagged_member_ids` references `trip_members.id` (validated server-side; array can't be a true FK).
  - `face_boxes_json`: array of `{ member_id?: uuid, x: number, y: number, w: number, h: number, score: number }` with coordinates normalized 0–1. `member_id` is set only when the box was confidently assigned to a tagged member.
- `resource_enrichments(resource_id PK → resources.id, title, summary, place_name, city, people text[], tags text[], mood, ocr_text, weather_json jsonb, generated_at)`
- `chapters(id, trip_id, owner_id, title, cover_url, spec_json jsonb, resource_ids uuid[], mode text NOT NULL DEFAULT 'normal' CHECK (mode IN ('simple','normal')), created_at)`
- `daily_steps(trip_id, date, steps, PRIMARY KEY(trip_id, date))`

**Server-only caches** (no anon/authenticated grants, RLS enabled with no policies → unreachable through the Data API; only the enrichment worker via `service_role` can read/write):
- `weather_cache(lat_round numeric(5,2), lng_round numeric(5,2), date, payload jsonb, PK(lat_round, lng_round, date))`
- `geocode_cache(lat_round numeric(5,2), lng_round numeric(5,2), payload jsonb, PK(lat_round, lng_round))`

Owner-only RLS on every user-facing table (children gated through the parent trip's owner). `anon` has no grants on any table. Storage bucket `resources` is private, keyed by owner folder.
