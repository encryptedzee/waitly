BEGIN;
-- statement
CREATE TABLE IF NOT EXISTS waitly_tracked_projects (
 outcome_id uuid PRIMARY KEY REFERENCES waitly_outcomes(id) ON DELETE CASCADE,
 accepted_at timestamptz,
 finalized_at timestamptz,
 issue_text text CHECK (issue_text IS NULL OR char_length(issue_text) BETWEEN 1 AND 1000),
 issue_opened_at timestamptz,
 CHECK ((issue_text IS NULL) = (issue_opened_at IS NULL))
);
-- statement
CREATE TABLE IF NOT EXISTS waitly_milestones (
 outcome_id uuid NOT NULL REFERENCES waitly_tracked_projects(outcome_id) ON DELETE CASCADE,
 position integer NOT NULL CHECK (position BETWEEN 1 AND 20),
 title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
 state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','submitted','accepted','changes')),
 note text NOT NULL DEFAULT '' CHECK (char_length(note)<=1000),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(outcome_id,position)
);
-- statement
CREATE TABLE IF NOT EXISTS waitly_tracking_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 outcome_id uuid NOT NULL REFERENCES waitly_tracked_projects(outcome_id) ON DELETE CASCADE,
 actor text NOT NULL CHECK (actor IN ('owner','guest')),
 kind text NOT NULL CHECK (kind IN ('start','submit','accept','changes','issue_open','issue_resolve','finish')),
 position integer,
 note text NOT NULL DEFAULT '' CHECK (char_length(note)<=1000),
 created_at timestamptz NOT NULL DEFAULT now()
);
-- statement
CREATE INDEX IF NOT EXISTS waitly_tracking_events_outcome_idx ON waitly_tracking_events(outcome_id,id DESC);
-- statement
CREATE OR REPLACE FUNCTION waitly_guard_tracked_completion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='completed' AND OLD.status IS DISTINCT FROM NEW.status AND EXISTS(SELECT 1 FROM waitly_tracked_projects WHERE outcome_id=NEW.id) THEN
  IF NOT EXISTS(SELECT 1 FROM waitly_tracked_projects WHERE outcome_id=NEW.id AND finalized_at IS NOT NULL AND issue_text IS NULL)
   OR NOT EXISTS(SELECT 1 FROM waitly_milestones WHERE outcome_id=NEW.id)
   OR EXISTS(SELECT 1 FROM waitly_milestones WHERE outcome_id=NEW.id AND state<>'accepted') THEN
   RAISE EXCEPTION 'Tracked outcome requires final creator acceptance' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END; $$;
-- statement
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='waitly_guard_tracked_completion_trigger' AND tgrelid='waitly_outcomes'::regclass) THEN
 CREATE TRIGGER waitly_guard_tracked_completion_trigger BEFORE UPDATE OF status ON waitly_outcomes FOR EACH ROW EXECUTE FUNCTION waitly_guard_tracked_completion();
 END IF;
END $$;
-- statement
CREATE OR REPLACE FUNCTION waitly_tracking_update(p_id uuid,p_uid text,p_hash text,p_action text,p_position integer,p_note text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE o waitly_outcomes%ROWTYPE; p waitly_tracked_projects%ROWTYPE; m waitly_milestones%ROWTYPE; a text; stamp timestamptz:=now();
BEGIN
 IF p_note IS NULL OR char_length(p_note)>1000 OR p_action IS NULL OR (p_uid IS NULL)=(p_hash IS NULL) THEN RETURN false; END IF;
 SELECT * INTO o FROM waitly_outcomes WHERE id=p_id AND mode='request' AND completion_rule='single' AND owner_uid IS NOT NULL AND ((p_uid IS NOT NULL AND owner_uid=p_uid) OR (p_hash IS NOT NULL AND guest_hash=p_hash)) FOR UPDATE;
 IF NOT FOUND OR o.status NOT IN ('pending','in_progress') THEN RETURN false; END IF;
 SELECT * INTO p FROM waitly_tracked_projects WHERE outcome_id=o.id;
 IF NOT FOUND THEN RETURN false; END IF;
 a:=CASE WHEN p_uid IS NOT NULL THEN 'owner' ELSE 'guest' END;
 IF p_action='start' AND a='guest' AND p.accepted_at IS NULL THEN
  UPDATE waitly_tracked_projects SET accepted_at=stamp WHERE outcome_id=o.id;
 ELSIF p_action IN ('submit','accept','changes') THEN
  IF p.accepted_at IS NULL OR p_position IS NULL THEN RETURN false; END IF;
  SELECT * INTO m FROM waitly_milestones WHERE outcome_id=o.id AND position=p_position;
  IF NOT FOUND THEN RETURN false; END IF;
  IF p_action='submit' AND a='guest' AND m.state IN ('pending','changes') THEN
   UPDATE waitly_milestones SET state='submitted',note=p_note,updated_at=stamp WHERE outcome_id=o.id AND position=p_position;
  ELSIF p_action='accept' AND a='owner' AND m.state='submitted' THEN
   UPDATE waitly_milestones SET state='accepted',updated_at=stamp WHERE outcome_id=o.id AND position=p_position;
  ELSIF p_action='changes' AND a='owner' AND m.state='submitted' AND char_length(trim(p_note))>0 THEN
   UPDATE waitly_milestones SET state='changes',note=p_note,updated_at=stamp WHERE outcome_id=o.id AND position=p_position;
  ELSE RETURN false; END IF;
 ELSIF p_action='issue_open' AND a='guest' AND p.issue_text IS NULL AND char_length(trim(p_note))>0 THEN
  UPDATE waitly_tracked_projects SET issue_text=p_note,issue_opened_at=stamp WHERE outcome_id=o.id;
 ELSIF p_action='issue_resolve' AND p.issue_text IS NOT NULL AND char_length(trim(p_note))>0 THEN
  UPDATE waitly_tracked_projects SET issue_text=NULL,issue_opened_at=NULL WHERE outcome_id=o.id;
 ELSIF p_action='finish' AND a='owner' AND p.accepted_at IS NOT NULL AND p.issue_text IS NULL AND EXISTS(SELECT 1 FROM waitly_milestones WHERE outcome_id=o.id) AND NOT EXISTS(SELECT 1 FROM waitly_milestones WHERE outcome_id=o.id AND state<>'accepted') THEN
  UPDATE waitly_tracked_projects SET finalized_at=stamp WHERE outcome_id=o.id;
 ELSE RETURN false; END IF;
 INSERT INTO waitly_tracking_events(outcome_id,actor,kind,position,note) VALUES(o.id,a,p_action,CASE WHEN p_action IN ('submit','accept','changes') THEN p_position ELSE NULL END,p_note);
 UPDATE waitly_outcomes SET status=CASE WHEN p_action='finish' THEN 'completed' WHEN p_action='start' OR o.status='in_progress' THEN 'in_progress' ELSE o.status END,updated_at=stamp,completed_at=CASE WHEN p_action='finish' THEN stamp ELSE NULL END WHERE id=o.id;
 RETURN true;
END; $$;
COMMIT;
