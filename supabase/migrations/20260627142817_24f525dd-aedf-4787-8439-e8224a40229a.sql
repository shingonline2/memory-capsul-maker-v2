
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='geocode_cache') THEN
    EXECUTE 'GRANT SELECT ON public.geocode_cache TO authenticated';
    EXECUTE 'GRANT ALL ON public.geocode_cache TO service_role';
    EXECUTE 'DROP POLICY IF EXISTS "geocode_cache readable by authenticated" ON public.geocode_cache';
    EXECUTE 'CREATE POLICY "geocode_cache readable by authenticated" ON public.geocode_cache FOR SELECT TO authenticated USING (true)';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='weather_cache') THEN
    EXECUTE 'GRANT SELECT ON public.weather_cache TO authenticated';
    EXECUTE 'GRANT ALL ON public.weather_cache TO service_role';
    EXECUTE 'DROP POLICY IF EXISTS "weather_cache readable by authenticated" ON public.weather_cache';
    EXECUTE 'CREATE POLICY "weather_cache readable by authenticated" ON public.weather_cache FOR SELECT TO authenticated USING (true)';
  END IF;
END $$;
