-- Historical weather and reverse-geocode cache rows contain rounded location
-- coordinates and dates. They are implementation details for the enrichment
-- worker, not user-facing data. Keep them reachable only through service_role.

DROP POLICY IF EXISTS "geocode_cache readable by authenticated" ON public.geocode_cache;
DROP POLICY IF EXISTS "weather_cache readable by authenticated" ON public.weather_cache;

REVOKE ALL ON public.geocode_cache FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.weather_cache FROM PUBLIC, anon, authenticated;

GRANT ALL ON public.geocode_cache TO service_role;
GRANT ALL ON public.weather_cache TO service_role;

ALTER TABLE public.geocode_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weather_cache ENABLE ROW LEVEL SECURITY;
