
-- B1: revoke unused anon SELECT (owner-only RLS makes it dead surface area)
REVOKE SELECT ON public.trips                FROM anon;
REVOKE SELECT ON public.trip_members         FROM anon;
REVOKE SELECT ON public.resources            FROM anon;
REVOKE SELECT ON public.resource_enrichments FROM anon;
REVOKE SELECT ON public.chapters             FROM anon;
REVOKE SELECT ON public.daily_steps          FROM anon;

-- B2: dedupe trips_validate_dates trigger
DROP TRIGGER IF EXISTS trips_validate_dates ON public.trips;
CREATE TRIGGER trips_validate_dates
  BEFORE INSERT OR UPDATE ON public.trips
  FOR EACH ROW EXECUTE FUNCTION public.validate_trip_dates();
