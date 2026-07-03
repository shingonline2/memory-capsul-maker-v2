-- Phase 3.1 cleanup: defense-in-depth + design-reskin prep

-- B1: Revoke remaining anon DML on all six tables. RLS already blocks at the
-- row level; this aligns the Data-API surface with the PRD's owner-only intent.
REVOKE INSERT, UPDATE, DELETE ON public.trips                FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.trip_members         FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.resources            FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.resource_enrichments FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.chapters             FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.daily_steps          FROM anon;

-- Re-skin prerequisite: optional cover images.
-- Phase 6 will write chapters.cover_url from ChapterSpec; trips.cover_url is
-- user-provided (later) and falls back to a deterministic gradient in UI.
ALTER TABLE public.trips    ADD COLUMN IF NOT EXISTS cover_url text;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS cover_url text;