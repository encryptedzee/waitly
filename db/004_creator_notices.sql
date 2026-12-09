BEGIN;
-- statement
CREATE TABLE IF NOT EXISTS waitly_notices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 outcome_id uuid NOT NULL REFERENCES waitly_outcomes(id),
 kind text NOT NULL CHECK (kind IN ('due_soon','overdue','completed','declined','cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(),
 read_at timestamptz,
 UNIQUE(outcome_id,kind)
);
-- statement
CREATE INDEX IF NOT EXISTS waitly_notices_outcome_created_idx ON waitly_notices(outcome_id,created_at DESC);
-- statement
CREATE OR REPLACE FUNCTION waitly_notice_on_close() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.owner_uid IS NOT NULL AND NEW.status IN ('completed','declined','cancelled') AND OLD.status IS DISTINCT FROM NEW.status THEN
  INSERT INTO waitly_notices(outcome_id,kind,created_at) VALUES(NEW.id,NEW.status,NEW.updated_at)
  ON CONFLICT(outcome_id,kind) DO NOTHING;
 END IF;
 RETURN NEW;
END;
$$;
-- statement
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='waitly_notice_close_trigger' AND tgrelid='waitly_outcomes'::regclass) THEN
  CREATE TRIGGER waitly_notice_close_trigger AFTER UPDATE OF status ON waitly_outcomes FOR EACH ROW EXECUTE FUNCTION waitly_notice_on_close();
 END IF;
END $$;
-- statement
CREATE OR REPLACE FUNCTION waitly_notice_on_followup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.state='queued' AND EXISTS (SELECT 1 FROM waitly_outcomes WHERE id=NEW.outcome_id AND owner_uid IS NOT NULL AND status IN ('pending','in_progress')) THEN
  INSERT INTO waitly_notices(outcome_id,kind,created_at) VALUES(NEW.outcome_id,NEW.kind,NEW.created_at)
  ON CONFLICT(outcome_id,kind) DO NOTHING;
 END IF;
 RETURN NEW;
END;
$$;
-- statement
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='waitly_notice_followup_trigger' AND tgrelid='waitly_followups'::regclass) THEN
  CREATE TRIGGER waitly_notice_followup_trigger AFTER INSERT ON waitly_followups FOR EACH ROW EXECUTE FUNCTION waitly_notice_on_followup();
 END IF;
END $$;
COMMIT;
