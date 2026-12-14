BEGIN;
-- Widen the existing bounded JSON allowance; no rows are removed or rewritten.
ALTER TABLE public.waitly_presentations DROP CONSTRAINT waitly_presentations_presentation_check, ADD CONSTRAINT waitly_presentations_presentation_check CHECK (jsonb_typeof(presentation)='object' AND octet_length(presentation::text)<=740000);
CREATE OR REPLACE FUNCTION public.waitly_limit_presentations() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE prior_bytes bigint:=0;
BEGIN
 PERFORM pg_advisory_xact_lock(487120140);
 IF TG_OP='UPDATE' THEN prior_bytes:=octet_length(OLD.presentation::text); END IF;
 IF (TG_OP='INSERT' AND (SELECT count(*) FROM waitly_presentations)>=500) OR (SELECT COALESCE(sum(octet_length(presentation::text)),0) FROM waitly_presentations)-prior_bytes+octet_length(NEW.presentation::text)>67108864 THEN
  RAISE EXCEPTION 'Visual page storage quota reached' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_visual_media_v2() RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT true $$;
COMMIT;
