ALTER TABLE public.chapters DROP CONSTRAINT IF EXISTS chapters_mode_check;
ALTER TABLE public.chapters ALTER COLUMN mode DROP DEFAULT;
UPDATE public.chapters SET mode='grounded_story' WHERE mode='simple';
UPDATE public.chapters SET mode='magazine_style' WHERE mode IN ('normal','magazine_style') OR mode IS NULL;
ALTER TABLE public.chapters ALTER COLUMN mode SET DEFAULT 'magazine_style';
ALTER TABLE public.chapters ADD CONSTRAINT chapters_mode_check CHECK (mode IN ('grounded_story','magazine_style'));