
ALTER TABLE public.resources
  ADD COLUMN IF NOT EXISTS tagged_member_ids uuid[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS resources_tagged_members_idx
  ON public.resources USING GIN (tagged_member_ids);
