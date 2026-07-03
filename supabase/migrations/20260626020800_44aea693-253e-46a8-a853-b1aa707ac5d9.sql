GRANT SELECT, INSERT, UPDATE, DELETE ON public.trips TO authenticated;
GRANT ALL ON public.trips TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trip_members TO authenticated;
GRANT ALL ON public.trip_members TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.resources TO authenticated;
GRANT ALL ON public.resources TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.resource_enrichments TO authenticated;
GRANT ALL ON public.resource_enrichments TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chapters TO authenticated;
GRANT ALL ON public.chapters TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_steps TO authenticated;
GRANT ALL ON public.daily_steps TO service_role;

-- Date range validation trigger on trips
CREATE OR REPLACE FUNCTION public.validate_trip_dates()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.start_date > NEW.end_date THEN
    RAISE EXCEPTION 'Trip start_date (%) must be on or before end_date (%)', NEW.start_date, NEW.end_date;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trips_validate_dates ON public.trips;
CREATE TRIGGER trips_validate_dates
BEFORE INSERT OR UPDATE ON public.trips
FOR EACH ROW EXECUTE FUNCTION public.validate_trip_dates();