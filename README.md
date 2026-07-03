# Memory Capsul

Memory Capsul is an AI travel-memory concierge. It turns a mixed pile of photos, voice notes, text notes, receipts, tickets, and screenshots into a grounded, editable chapter with a route map, restored context, and useful insights.

Built for the Kaggle **AI Agents: Intensive Vibe Coding Capstone Project**. Recommended track: **Concierge Agents**.

- Live prototype (v1): [memory-capsul.talic-sandbox.dev](https://memory-capsul.talic-sandbox.dev/)
- V2 no-login experience: deploy this repository, then open `/demo`
- Submission source: [github.com/shingonline2/memory-capsul-maker-v2](https://github.com/shingonline2/memory-capsul-maker-v2)

## The problem

Trip media usually dies in a camera roll. Remembering what happened means manually matching photos to dates, voice notes, places, people, receipts, and weather. Memory Capsul makes that reconstruction low-effort while keeping the traveler in control of the final story.

## What the agent workflow does

1. **Capture:** the traveler adds a photo, audio recording, text note, receipt, ticket, or screenshot. Capture time and optional GPS are preserved.
2. **Enrichment agent:** Gemini 2.5 Flash interprets the resource using a kind-specific prompt and strict JSON schema. It produces a title, summary, place, people/actions, tags, mood, OCR, or transcript.
3. **Context tools:** server-side Open-Meteo and Nominatim calls restore historical weather and location context. Results are cached in service-role-only tables.
4. **Chapter agent:** selected resources are sorted and grouped deterministically. Gemini authors only the chapter title, subtitle, and daily summaries; routes, cards, counts, and insights remain evidence-backed code.
5. **Human control:** users can correct resource metadata and chapter prose. Failed enrichment is visible and retryable; there is no silent fake-success path.

```mermaid
flowchart LR
  A[Photo / voice / text] --> B[Authenticated capture]
  B --> C[Enrichment agent]
  C --> D[Structured Zod validation]
  C --> E[Weather tool]
  C --> F[Geocode tool]
  D --> G[(Private Supabase data)]
  E --> G
  F --> G
  G --> H[Traveler selects memories]
  H --> I[Chapter agent]
  I --> J[Deterministic route, cards, insights]
  I --> K[AI-authored narrative layer]
  J --> L[Editable chapter]
  K --> L
```

## Capstone concepts demonstrated

| Concept | Evidence |
| --- | --- |
| Agent system | Two specialist, server-side Gemini workflows in `src/lib/enrichment.server.ts` and `src/lib/chapters.server.ts`, each with explicit goals, bounded context, structured output, and failure handling. |
| Security features | Supabase Auth, owner-only RLS, private storage, short-lived signed URLs, server-only secrets, Zod input/output validation, capped AI inputs, and service-role-only location caches. |
| Deployability | TanStack Start production build targeting Cloudflare Workers, Supabase migrations, environment-based configuration, a public v1 prototype, and a no-login v2 `/demo`. |

## Architecture

- **Frontend:** React 19, TanStack Start/Router/Query, Tailwind CSS, shadcn/ui
- **Runtime:** Cloudflare Workers through Nitro
- **Data:** Supabase Postgres, Auth, private Storage, row-level security
- **AI:** OpenAI-compatible AI gateway with `google/gemini-2.5-flash`
- **Context:** Open-Meteo historical weather and Nominatim reverse geocoding
- **Maps:** MapLibre GL with MapTiler or OpenStreetMap tiles
- **Validation:** Zod plus gateway JSON Schema, including one schema-repair attempt

More implementation detail lives in [`ARCHITECTURE.md`](ARCHITECTURE.md); product intent and constraints live in [`PRD.md`](PRD.md).

## Run locally

Requirements: Node.js 22 and a Supabase project.

```bash
npm ci
cp .env.example .env
npm run dev
```

Fill the values in `.env`. Keep the Supabase service-role key, AI gateway key, and enrichment-signing secret in the host's server-side secret manager. Restrict the publishable MapTiler key by allowed HTTP referrers.

Apply the SQL files in `supabase/migrations/` in filename order, then configure runtime secrets in the deployment provider's server-side secret manager.

## Verify

```bash
npm run build
npm run lint
```

The production build completes. ESLint has no errors; the remaining warnings are the standard Fast Refresh warning for shadcn files that export both components and style helpers.

## Privacy and safety design

- Every user-facing row is owner-scoped through RLS.
- Media stays in a private bucket and is served through expiring signed URLs.
- The service-role client only runs in `.server.ts` modules.
- AI inputs are validated and capped; AI outputs must pass strict schemas.
- Face references are passed in-context only. No face embeddings or cross-photo identity database is created.
- Weather/geocode caches are inaccessible to anonymous and authenticated clients.
- A succeeded enrichment is idempotent. Failures surface the real reason and require an explicit retry.

## Repository guide

```text
src/routes/                  Pages and public /demo
src/lib/enrichment.server.ts Multimodal enrichment agent and context tools
src/lib/chapters.server.ts   Grounded chapter composition agent
src/lib/*.functions.ts       Authenticated server functions
supabase/migrations/         Schema, RLS, storage, and cache hardening
```

## Known submission boundary

The linked public deployment is the v1 product prototype and landing experience. This v2 source adds `/demo`, which uses representative static content so judges can inspect the revised product walkthrough without an account or private travel media after deploying or running the repository. The authenticated workflow is the real production path and requires a configured backend. This repository intentionally uses Gemini through an OpenAI-compatible AI gateway rather than Google ADK; the writeup describes the implemented architecture directly rather than claiming an unused framework.
