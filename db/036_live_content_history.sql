BEGIN;
CREATE TABLE IF NOT EXISTS public.waitly_content_revisions (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 outcome_id uuid NOT NULL REFERENCES public.waitly_outcomes(id) ON DELETE CASCADE,
 previous_title text NOT NULL,
 previous_description text NOT NULL,
 title text NOT NULL,
 description text NOT NULL,
 created_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS waitly_content_revisions_outcome_idx
 ON public.waitly_content_revisions(outcome_id,id DESC);
REVOKE ALL ON public.waitly_content_revisions FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.waitly_record_content_revision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO public.waitly_content_revisions(
  outcome_id,previous_title,previous_description,title,description,created_at
 ) VALUES (NEW.id,OLD.title,OLD.description,NEW.title,NEW.description,NEW.updated_at);
 RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS waitly_content_revision ON public.waitly_outcomes;
CREATE TRIGGER waitly_content_revision
 AFTER UPDATE OF title,description ON public.waitly_outcomes
 FOR EACH ROW WHEN (NEW.owner_uid IS NOT NULL AND
  (OLD.title,OLD.description) IS DISTINCT FROM (NEW.title,NEW.description))
 EXECUTE FUNCTION public.waitly_record_content_revision();
COMMIT;
