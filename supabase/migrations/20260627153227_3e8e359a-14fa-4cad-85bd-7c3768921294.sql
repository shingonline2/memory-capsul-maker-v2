-- Trip story language (idempotent)
ALTER TABLE public.trips
  ADD COLUMN IF NOT EXISTS default_language text NOT NULL DEFAULT 'en';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'trips_default_language_check'
  ) THEN
    ALTER TABLE public.trips
      ADD CONSTRAINT trips_default_language_check
      CHECK (default_language IN ('en', 'zh-Hant'));
  END IF;
END $$;

-- Trip member avatar (idempotent)
ALTER TABLE public.trip_members
  ADD COLUMN IF NOT EXISTS avatar_path text;

-- Drop unused face descriptors column (face recognition out of scope; only detection used)
ALTER TABLE public.trip_members
  DROP COLUMN IF EXISTS face_descriptors_json;

-- Per-photo face bounding boxes from MediaPipe Face Detector
ALTER TABLE public.resources
  ADD COLUMN IF NOT EXISTS face_boxes_json jsonb;
