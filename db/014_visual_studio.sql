BEGIN;
-- statement
CREATE TABLE IF NOT EXISTS waitly_presentations(
 outcome_id uuid PRIMARY KEY REFERENCES waitly_outcomes(id) ON DELETE CASCADE,
 presentation jsonb NOT NULL CHECK(jsonb_typeof(presentation)='object' AND octet_length(presentation::text)<=124000),
 created_at timestamptz NOT NULL DEFAULT now()
);
-- statement
CREATE OR REPLACE FUNCTION waitly_limit_presentations() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(487120140);
 IF (SELECT count(*) FROM waitly_presentations)>=500 OR (SELECT COALESCE(sum(octet_length(presentation::text)),0) FROM waitly_presentations)+octet_length(NEW.presentation::text)>12000000 THEN
  RAISE EXCEPTION 'Visual page testing quota reached' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END; $$;
-- statement
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='waitly_presentation_quota' AND tgrelid='waitly_presentations'::regclass) THEN
 CREATE TRIGGER waitly_presentation_quota BEFORE INSERT ON waitly_presentations FOR EACH ROW EXECUTE FUNCTION waitly_limit_presentations();
END IF; END $$;
COMMIT;
