-- Phase 4 prep
-- 1. resources: retry counter + enriched_at + tighten device_tz

UPDATE public.resources
   SET device_tz = COALESCE(device_tz, 'UTC')
 WHERE device_tz IS NULL;

ALTER TABLE public.resources
  ALTER COLUMN device_tz SET NOT NULL;

ALTER TABLE public.resources
  ADD COLUMN IF NOT EXISTS enrichment_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS enriched_at timestamptz NULL;

CREATE INDEX IF NOT EXISTS resources_trip_captured_idx
  ON public.resources (trip_id, captured_at);

-- 2. Server-only caches. Only the enrichment worker (service_role) touches
-- these. No anon/authenticated grants → RLS not needed; the Data API can't
-- reach them at all.

CREATE TABLE IF NOT EXISTS public.weather_cache (
  lat_round numeric(5,2) NOT NULL,
  lng_round numeric(5,2) NOT NULL,
  date date NOT NULL,
  payload jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (lat_round, lng_round, date)
);

REVOKE ALL ON public.weather_cache FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.weather_cache TO service_role;
ALTER TABLE public.weather_cache ENABLE ROW LEVEL SECURITY;
-- No policies → no one but service_role (which bypasses RLS) can read/write.

CREATE TABLE IF NOT EXISTS public.geocode_cache (
  lat_round numeric(5,2) NOT NULL,
  lng_round numeric(5,2) NOT NULL,
  payload jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (lat_round, lng_round)
);

REVOKE ALL ON public.geocode_cache FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.geocode_cache TO service_role;
ALTER TABLE public.geocode_cache ENABLE ROW LEVEL SECURITY;