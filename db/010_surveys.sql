BEGIN;
-- statement
CREATE TABLE IF NOT EXISTS waitly_surveys (
 outcome_id uuid PRIMARY KEY REFERENCES waitly_outcomes(id) ON DELETE CASCADE,
 questions jsonb NOT NULL CHECK (jsonb_typeof(questions)='array' AND jsonb_array_length(questions) BETWEEN 1 AND 10),
 target integer NOT NULL CHECK (target BETWEEN 1 AND 200),
 relay boolean NOT NULL DEFAULT false,
 closed_at timestamptz,
 close_reason text CHECK (close_reason IN ('target','manual')),
 CHECK ((closed_at IS NULL)=(close_reason IS NULL))
);
-- statement
CREATE TABLE IF NOT EXISTS waitly_survey_responses (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 outcome_id uuid NOT NULL REFERENCES waitly_surveys(outcome_id) ON DELETE CASCADE,
 member_id uuid REFERENCES waitly_participants(id),
 response_hash char(64) NOT NULL CHECK (response_hash ~ '^[a-f0-9]{64}$'),
 answers jsonb NOT NULL CHECK (jsonb_typeof(answers)='array' AND jsonb_array_length(answers) BETWEEN 1 AND 10),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(outcome_id,response_hash)
);
-- statement
CREATE UNIQUE INDEX IF NOT EXISTS waitly_survey_member_unique ON waitly_survey_responses(outcome_id,member_id) WHERE member_id IS NOT NULL;
-- statement
CREATE INDEX IF NOT EXISTS waitly_survey_responses_outcome_idx ON waitly_survey_responses(outcome_id,created_at,id);
-- statement
CREATE OR REPLACE FUNCTION waitly_guard_survey_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status IS DISTINCT FROM NEW.status AND EXISTS(SELECT 1 FROM waitly_surveys WHERE outcome_id=NEW.id) THEN
  IF NEW.status='declined' OR (NEW.status='completed' AND NOT EXISTS(SELECT 1 FROM waitly_surveys WHERE outcome_id=NEW.id AND closed_at IS NOT NULL))
   OR (NEW.status='in_progress' AND NOT EXISTS(SELECT 1 FROM waitly_survey_responses WHERE outcome_id=NEW.id)) THEN
   RAISE EXCEPTION 'Survey response or creator close required' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END; $$;
-- statement
CREATE OR REPLACE FUNCTION waitly_guard_survey_member() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status IS DISTINCT FROM NEW.status AND EXISTS(SELECT 1 FROM waitly_surveys WHERE outcome_id=NEW.outcome_id)
 AND (NEW.status<>'completed' OR NOT EXISTS(SELECT 1 FROM waitly_survey_responses WHERE outcome_id=NEW.outcome_id AND member_id=NEW.id)) THEN
  RAISE EXCEPTION 'Survey response required' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END; $$;
-- statement
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='waitly_guard_survey_status_trigger' AND tgrelid='waitly_outcomes'::regclass) THEN
 CREATE TRIGGER waitly_guard_survey_status_trigger BEFORE UPDATE OF status ON waitly_outcomes FOR EACH ROW EXECUTE FUNCTION waitly_guard_survey_status();
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='waitly_guard_survey_member_trigger' AND tgrelid='waitly_participants'::regclass) THEN
 CREATE TRIGGER waitly_guard_survey_member_trigger BEFORE UPDATE OF status ON waitly_participants FOR EACH ROW EXECUTE FUNCTION waitly_guard_survey_member();
 END IF;
END $$;
-- statement
CREATE OR REPLACE FUNCTION waitly_submit_survey(p_id uuid,p_link_hash text,p_response_hash text,p_answers jsonb) RETURNS text LANGUAGE plpgsql AS $$
DECLARE o waitly_outcomes%ROWTYPE; s waitly_surveys%ROWTYPE; m uuid; q jsonb; ans jsonb; val text; i integer; received integer; done boolean;
BEGIN
 IF p_link_hash IS NULL OR p_response_hash IS NULL OR p_response_hash !~ '^[a-f0-9]{64}$' THEN RETURN 'not_found'; END IF;
 SELECT * INTO o FROM waitly_outcomes WHERE id=p_id AND mode='request' AND owner_uid IS NOT NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 SELECT * INTO s FROM waitly_surveys WHERE outcome_id=o.id;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF o.completion_rule='all' THEN
  SELECT id INTO m FROM waitly_participants WHERE outcome_id=o.id AND token_hash=p_link_hash;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF EXISTS(SELECT 1 FROM waitly_survey_responses WHERE outcome_id=o.id AND member_id=m) THEN RETURN 'duplicate'; END IF;
  p_response_hash:=p_link_hash;
 ELSE
  IF o.guest_hash<>p_link_hash THEN RETURN 'not_found'; END IF;
  IF EXISTS(SELECT 1 FROM waitly_survey_responses WHERE outcome_id=o.id AND response_hash=p_response_hash AND member_id IS NULL) THEN RETURN 'duplicate'; END IF;
 END IF;
 IF o.status NOT IN ('pending','in_progress') OR s.closed_at IS NOT NULL OR o.deadline<=clock_timestamp() THEN RETURN 'closed'; END IF;
 IF p_answers IS NULL OR jsonb_typeof(p_answers)<>'array' OR jsonb_array_length(p_answers)<>jsonb_array_length(s.questions) THEN RETURN 'invalid'; END IF;
 FOR i IN 0..jsonb_array_length(s.questions)-1 LOOP
  q:=s.questions->i; ans:=p_answers->i;
  IF jsonb_typeof(ans)<>'string' THEN RETURN 'invalid'; END IF;
  val:=ans#>>'{}';
  IF char_length(trim(val))<1 OR char_length(val)>500 THEN RETURN 'invalid'; END IF;
  IF q->>'type'='choice' THEN
   IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(q->'options') x WHERE x=val) THEN RETURN 'invalid'; END IF;
  ELSIF q->>'type'<>'text' THEN RETURN 'invalid'; END IF;
 END LOOP;
 SELECT count(*) INTO received FROM waitly_survey_responses WHERE outcome_id=o.id;
 IF received>=s.target THEN RETURN 'closed'; END IF;
 INSERT INTO waitly_survey_responses(outcome_id,member_id,response_hash,answers) VALUES(o.id,m,p_response_hash,p_answers);
 IF m IS NOT NULL THEN UPDATE waitly_participants SET status='completed',updated_at=now() WHERE id=m; END IF;
 done:=received+1>=s.target;
 IF done THEN UPDATE waitly_surveys SET closed_at=now(),close_reason='target' WHERE outcome_id=o.id; END IF;
 UPDATE waitly_outcomes SET status=CASE WHEN done THEN 'completed' ELSE 'in_progress' END,updated_at=now(),completed_at=CASE WHEN done THEN now() ELSE NULL END WHERE id=o.id;
 RETURN 'saved';
END; $$;
-- statement
CREATE OR REPLACE FUNCTION waitly_close_survey(p_id uuid,p_uid text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE o waitly_outcomes%ROWTYPE;
BEGIN
 SELECT * INTO o FROM waitly_outcomes WHERE id=p_id AND owner_uid=p_uid FOR UPDATE;
 IF NOT FOUND OR o.status NOT IN ('pending','in_progress') THEN RETURN false; END IF;
 UPDATE waitly_surveys SET closed_at=now(),close_reason='manual' WHERE outcome_id=o.id AND closed_at IS NULL;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE waitly_outcomes SET status='completed',completed_at=now(),updated_at=now() WHERE id=o.id;
 INSERT INTO waitly_events(outcome_id,actor,status,note) VALUES(o.id,'owner','completed','Collection closed by requester');
 RETURN true;
END; $$;
COMMIT;
