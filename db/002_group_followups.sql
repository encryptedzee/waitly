BEGIN;
-- statement
ALTER TABLE waitly_outcomes ADD COLUMN IF NOT EXISTS completion_rule text NOT NULL DEFAULT 'single' CHECK (completion_rule IN ('single','all') AND (mode='request' OR completion_rule='single'));
-- statement
CREATE TABLE IF NOT EXISTS waitly_participants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 outcome_id uuid NOT NULL REFERENCES waitly_outcomes(id),
 name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
 token_hash char(64) UNIQUE NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','completed','declined')),
 updated_at timestamptz NOT NULL DEFAULT now()
);
-- statement
CREATE INDEX IF NOT EXISTS waitly_participants_outcome_idx ON waitly_participants(outcome_id);
-- statement
ALTER TABLE waitly_events ADD COLUMN IF NOT EXISTS participant_id uuid REFERENCES waitly_participants(id);
-- statement
CREATE TABLE IF NOT EXISTS waitly_followups (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 outcome_id uuid NOT NULL REFERENCES waitly_outcomes(id),
 kind text NOT NULL CHECK (kind IN ('due_soon','overdue')),
 state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(outcome_id,kind)
);
-- statement
CREATE OR REPLACE FUNCTION waitly_member_update(p_hash text,p_status text,p_note text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE v_id uuid; v_outcome uuid; v_parent waitly_outcomes%ROWTYPE; v_member waitly_participants%ROWTYPE; v_status text;
BEGIN
 IF p_status IS NULL OR p_status NOT IN ('in_progress','completed','declined') OR p_note IS NULL OR char_length(p_note)>500 THEN RETURN false; END IF;
 SELECT id,outcome_id INTO v_id,v_outcome FROM waitly_participants WHERE token_hash=p_hash;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT * INTO v_parent FROM waitly_outcomes WHERE id=v_outcome FOR UPDATE;
 IF NOT FOUND OR v_parent.completion_rule<>'all' OR v_parent.mode<>'request' OR v_parent.status NOT IN ('pending','in_progress') THEN RETURN false; END IF;
 SELECT * INTO v_member FROM waitly_participants WHERE id=v_id;
 IF NOT FOUND OR v_member.status NOT IN ('pending','in_progress') OR v_member.status=p_status THEN RETURN false; END IF;
 UPDATE waitly_participants SET status=p_status,updated_at=now() WHERE id=v_id;
 SELECT CASE WHEN bool_or(status='declined') THEN 'declined' WHEN bool_and(status='completed') THEN 'completed' ELSE 'in_progress' END INTO v_status FROM waitly_participants WHERE outcome_id=v_outcome;
 UPDATE waitly_outcomes SET status=v_status,updated_at=now(),completed_at=CASE WHEN v_status='completed' THEN now() ELSE NULL END WHERE id=v_outcome;
 INSERT INTO waitly_events(outcome_id,actor,status,note,participant_id) VALUES(v_outcome,'guest',p_status,p_note,v_id);
 RETURN true;
END; $$;
-- statement
CREATE OR REPLACE FUNCTION waitly_queue_followups() RETURNS integer LANGUAGE sql AS $$
 WITH candidates AS (
  SELECT o.id,CASE WHEN o.deadline<=now() THEN 'overdue' ELSE 'due_soon' END AS kind
  FROM waitly_outcomes o
  WHERE o.status IN ('pending','in_progress') AND o.deadline<=now()+interval '24 hours'
  AND NOT EXISTS (SELECT 1 FROM waitly_followups f WHERE f.outcome_id=o.id AND f.kind=CASE WHEN o.deadline<=now() THEN 'overdue' ELSE 'due_soon' END)
  ORDER BY o.deadline,o.id LIMIT 100 FOR UPDATE OF o SKIP LOCKED
 ), queued AS (
  INSERT INTO waitly_followups(outcome_id,kind) SELECT id,kind FROM candidates ON CONFLICT(outcome_id,kind) DO NOTHING RETURNING id
 ) SELECT count(*)::integer FROM queued;
$$;
-- statement
CREATE OR REPLACE FUNCTION waitly_close_followups() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status IN ('completed','declined','cancelled') AND OLD.status IS DISTINCT FROM NEW.status THEN
  UPDATE waitly_followups SET state='cancelled' WHERE outcome_id=NEW.id AND state='queued';
 END IF;
 RETURN NEW;
END; $$;
-- statement
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='waitly_close_followups_trigger' AND tgrelid='waitly_outcomes'::regclass) THEN
 CREATE TRIGGER waitly_close_followups_trigger AFTER UPDATE OF status ON waitly_outcomes FOR EACH ROW EXECUTE FUNCTION waitly_close_followups();
 END IF;
END $$;
COMMIT;
