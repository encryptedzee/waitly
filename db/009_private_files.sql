BEGIN;
-- statement
CREATE TABLE IF NOT EXISTS waitly_file_requests (
 outcome_id uuid PRIMARY KEY REFERENCES waitly_outcomes(id) ON DELETE CASCADE
);
-- statement
CREATE TABLE IF NOT EXISTS waitly_files (
 id uuid PRIMARY KEY,
 outcome_id uuid NOT NULL REFERENCES waitly_outcomes(id) ON DELETE CASCADE,
 member_id uuid REFERENCES waitly_participants(id),
 milestone_position integer,
 filename text NOT NULL CHECK (char_length(filename) BETWEEN 1 AND 150),
 media_type text NOT NULL CHECK (media_type IN ('application/pdf','image/png','image/jpeg')),
 byte_size integer NOT NULL CHECK (byte_size BETWEEN 1 AND 2097152),
 state text NOT NULL DEFAULT 'reserved' CHECK (state IN ('reserved','ready')),
 created_at timestamptz NOT NULL DEFAULT now(),
 ready_at timestamptz,
 FOREIGN KEY(outcome_id,milestone_position) REFERENCES waitly_milestones(outcome_id,position),
 CHECK (member_id IS NULL OR milestone_position IS NULL)
);
-- statement
CREATE INDEX IF NOT EXISTS waitly_files_outcome_idx ON waitly_files(outcome_id,created_at);
-- statement
CREATE OR REPLACE FUNCTION waitly_reserve_file(p_id uuid,p_outcome uuid,p_hash text,p_position integer,p_filename text,p_media text,p_bytes integer) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE o waitly_outcomes%ROWTYPE; m uuid; member_state text;
BEGIN
 PERFORM pg_advisory_xact_lock(821604921);
 SELECT * INTO o FROM waitly_outcomes WHERE id=p_outcome AND mode='request' AND owner_uid IS NOT NULL FOR UPDATE;
 IF NOT FOUND OR o.status NOT IN ('pending','in_progress') THEN RETURN false; END IF;
 IF o.completion_rule='all' THEN
  SELECT id,status INTO m,member_state FROM waitly_participants WHERE outcome_id=o.id AND token_hash=p_hash;
  IF NOT FOUND OR member_state NOT IN ('pending','in_progress') THEN RETURN false; END IF;
 ELSIF o.guest_hash<>p_hash THEN RETURN false; END IF;
 IF p_position IS NULL THEN
  IF NOT EXISTS(SELECT 1 FROM waitly_file_requests WHERE outcome_id=o.id) THEN RETURN false; END IF;
 ELSE
  IF m IS NOT NULL OR NOT EXISTS(SELECT 1 FROM waitly_tracked_projects p JOIN waitly_milestones x ON x.outcome_id=p.outcome_id WHERE p.outcome_id=o.id AND p.accepted_at IS NOT NULL AND x.position=p_position AND x.state IN ('pending','changes')) THEN RETURN false; END IF;
 END IF;
 IF p_bytes NOT BETWEEN 1 AND 2097152 OR (SELECT count(*) FROM waitly_files WHERE outcome_id=o.id)>=40
 OR (SELECT count(*) FROM waitly_files WHERE outcome_id=o.id AND member_id IS NOT DISTINCT FROM m)>=10
 OR (SELECT coalesce(sum(byte_size),0) FROM waitly_files)+p_bytes>67108864
 OR (SELECT count(*) FROM waitly_files)>=300 THEN RETURN false; END IF;
 INSERT INTO waitly_files(id,outcome_id,member_id,milestone_position,filename,media_type,byte_size) VALUES(p_id,o.id,m,p_position,p_filename,p_media,p_bytes);
 RETURN true;
END; $$;
-- statement
CREATE OR REPLACE FUNCTION waitly_ready_file(p_id uuid,p_hash text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE f waitly_files%ROWTYPE; o waitly_outcomes%ROWTYPE;
BEGIN
 SELECT * INTO f FROM waitly_files WHERE id=p_id;
 IF NOT FOUND OR f.state<>'reserved' THEN RETURN false; END IF;
 SELECT * INTO o FROM waitly_outcomes WHERE id=f.outcome_id FOR UPDATE;
 IF NOT FOUND OR o.status NOT IN ('pending','in_progress') THEN RETURN false; END IF;
 IF f.member_id IS NULL THEN
  IF o.completion_rule<>'single' OR o.guest_hash<>p_hash THEN RETURN false; END IF;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM waitly_participants WHERE id=f.member_id AND outcome_id=o.id AND token_hash=p_hash AND status IN ('pending','in_progress')) THEN RETURN false; END IF;
 END IF;
 IF f.milestone_position IS NOT NULL AND NOT EXISTS(SELECT 1 FROM waitly_milestones WHERE outcome_id=o.id AND position=f.milestone_position AND state IN ('pending','changes')) THEN RETURN false; END IF;
 UPDATE waitly_files SET state='ready',ready_at=now() WHERE id=f.id AND state='reserved';
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE waitly_outcomes SET updated_at=now() WHERE id=o.id;
 RETURN true;
END; $$;
-- statement
CREATE OR REPLACE FUNCTION waitly_guard_document_completion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='completed' AND OLD.status IS DISTINCT FROM NEW.status AND EXISTS(SELECT 1 FROM waitly_file_requests WHERE outcome_id=NEW.id) THEN
  IF NEW.completion_rule='single' AND NOT EXISTS(SELECT 1 FROM waitly_files WHERE outcome_id=NEW.id AND member_id IS NULL AND milestone_position IS NULL AND state='ready') THEN RAISE EXCEPTION 'A document is required' USING ERRCODE='23514'; END IF;
  IF NEW.completion_rule='all' AND EXISTS(SELECT 1 FROM waitly_participants p WHERE p.outcome_id=NEW.id AND NOT EXISTS(SELECT 1 FROM waitly_files f WHERE f.outcome_id=NEW.id AND f.member_id=p.id AND f.milestone_position IS NULL AND f.state='ready')) THEN RAISE EXCEPTION 'Each participant must submit a document' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END; $$;
-- statement
CREATE OR REPLACE FUNCTION waitly_guard_member_document() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='completed' AND OLD.status IS DISTINCT FROM NEW.status AND EXISTS(SELECT 1 FROM waitly_file_requests WHERE outcome_id=NEW.outcome_id)
 AND NOT EXISTS(SELECT 1 FROM waitly_files WHERE outcome_id=NEW.outcome_id AND member_id=NEW.id AND milestone_position IS NULL AND state='ready') THEN RAISE EXCEPTION 'A document is required' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END; $$;
-- statement
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='waitly_guard_document_completion_trigger' AND tgrelid='waitly_outcomes'::regclass) THEN
 CREATE TRIGGER waitly_guard_document_completion_trigger BEFORE UPDATE OF status ON waitly_outcomes FOR EACH ROW EXECUTE FUNCTION waitly_guard_document_completion();
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='waitly_guard_member_document_trigger' AND tgrelid='waitly_participants'::regclass) THEN
 CREATE TRIGGER waitly_guard_member_document_trigger BEFORE UPDATE OF status ON waitly_participants FOR EACH ROW EXECUTE FUNCTION waitly_guard_member_document();
 END IF;
END $$;
COMMIT;
