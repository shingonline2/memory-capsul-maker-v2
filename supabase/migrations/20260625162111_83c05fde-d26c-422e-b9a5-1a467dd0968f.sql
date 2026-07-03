
CREATE TYPE public.resource_kind AS ENUM ('photo','voice','text');
CREATE TYPE public.resource_sub_type AS ENUM ('photo','receipt','ticket','screenshot');
CREATE TYPE public.enrichment_status AS ENUM ('pending','succeeded','failed');

CREATE TABLE public.trips (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  start_date  DATE NOT NULL,
  end_date    DATE NOT NULL,
  cities      TEXT[] NOT NULL DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trips TO authenticated;
GRANT ALL ON public.trips TO service_role;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
CREATE POLICY "trips owner all" ON public.trips
  FOR ALL TO authenticated
  USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
CREATE INDEX trips_owner_idx ON public.trips(owner_id);

CREATE TABLE public.trip_members (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id       UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  display_name  TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trip_members TO authenticated;
GRANT ALL ON public.trip_members TO service_role;
ALTER TABLE public.trip_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "trip_members via trip owner" ON public.trip_members
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_id AND t.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_id AND t.owner_id = auth.uid()));
CREATE INDEX trip_members_trip_idx ON public.trip_members(trip_id);

CREATE TABLE public.resources (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id            UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  owner_id           UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind               public.resource_kind NOT NULL,
  sub_type           public.resource_sub_type,
  storage_path       TEXT,
  captured_at        TIMESTAMPTZ NOT NULL,
  lat                DOUBLE PRECISION,
  lng                DOUBLE PRECISION,
  device_tz          TEXT,
  raw_text           TEXT,
  duration_ms        INTEGER,
  enrichment_status  public.enrichment_status NOT NULL DEFAULT 'pending',
  enrichment_error   TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.resources TO authenticated;
GRANT ALL ON public.resources TO service_role;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "resources owner all" ON public.resources
  FOR ALL TO authenticated
  USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
CREATE INDEX resources_trip_idx ON public.resources(trip_id);
CREATE INDEX resources_owner_idx ON public.resources(owner_id);
CREATE INDEX resources_captured_at_idx ON public.resources(captured_at);

CREATE TABLE public.resource_enrichments (
  resource_id   UUID PRIMARY KEY REFERENCES public.resources(id) ON DELETE CASCADE,
  title         TEXT,
  summary       TEXT,
  place_name    TEXT,
  city          TEXT,
  people        TEXT[] NOT NULL DEFAULT '{}',
  tags          TEXT[] NOT NULL DEFAULT '{}',
  mood          TEXT,
  ocr_text      TEXT,
  weather_json  JSONB,
  generated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.resource_enrichments TO authenticated;
GRANT ALL ON public.resource_enrichments TO service_role;
ALTER TABLE public.resource_enrichments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "resource_enrichments via resource owner" ON public.resource_enrichments
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.resources r WHERE r.id = resource_id AND r.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.resources r WHERE r.id = resource_id AND r.owner_id = auth.uid()));

CREATE TABLE public.chapters (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id       UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  owner_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  spec_json     JSONB NOT NULL,
  resource_ids  UUID[] NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chapters TO authenticated;
GRANT ALL ON public.chapters TO service_role;
ALTER TABLE public.chapters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "chapters owner all" ON public.chapters
  FOR ALL TO authenticated
  USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
CREATE INDEX chapters_trip_idx ON public.chapters(trip_id);

CREATE TABLE public.daily_steps (
  trip_id  UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  date     DATE NOT NULL,
  steps    INTEGER NOT NULL CHECK (steps >= 0),
  PRIMARY KEY (trip_id, date)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_steps TO authenticated;
GRANT ALL ON public.daily_steps TO service_role;
ALTER TABLE public.daily_steps ENABLE ROW LEVEL SECURITY;
CREATE POLICY "daily_steps via trip owner" ON public.daily_steps
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_id AND t.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.trips t WHERE t.id = trip_id AND t.owner_id = auth.uid()));
