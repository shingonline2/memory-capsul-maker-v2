ALTER TABLE public.trip_members ADD COLUMN IF NOT EXISTS relationship text NULL;
ALTER TABLE public.resource_enrichments ADD COLUMN IF NOT EXISTS people_actions jsonb NULL;