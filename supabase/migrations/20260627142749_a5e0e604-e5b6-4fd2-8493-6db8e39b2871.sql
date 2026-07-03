
-- 1. Trip default language
ALTER TABLE public.trips
  ADD COLUMN IF NOT EXISTS default_language text NOT NULL DEFAULT 'en'
    CHECK (default_language IN ('en','zh-Hant'));

-- 2. Trip member avatar + face descriptors
ALTER TABLE public.trip_members
  ADD COLUMN IF NOT EXISTS avatar_path text,
  ADD COLUMN IF NOT EXISTS face_descriptors_json jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 3. Chapter generation mode
ALTER TABLE public.chapters
  ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'normal'
    CHECK (mode IN ('simple','normal'));

-- 4. places_cache (server-cached Nominatim lookups, public read OK — no PII)
CREATE TABLE IF NOT EXISTS public.places_cache (
  query text PRIMARY KEY,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  display_name text NOT NULL,
  cached_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.places_cache TO authenticated;
GRANT ALL ON public.places_cache TO service_role;
ALTER TABLE public.places_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "places_cache readable by authenticated"
  ON public.places_cache FOR SELECT TO authenticated USING (true);

-- 5. profiles (UI language preference, future-proof for display name/avatar)
CREATE TABLE IF NOT EXISTS public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  ui_language text NOT NULL DEFAULT 'en' CHECK (ui_language IN ('en','zh-Hant')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles owner read"
  ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "profiles owner insert"
  ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "profiles owner update"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

DROP TRIGGER IF EXISTS profiles_touch_updated_at ON public.profiles;
CREATE TRIGGER profiles_touch_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
