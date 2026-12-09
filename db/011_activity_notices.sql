BEGIN;
-- statement
ALTER TABLE waitly_notices DROP CONSTRAINT IF EXISTS waitly_notices_kind_check;
-- statement
ALTER TABLE waitly_notices ADD CONSTRAINT waitly_notices_kind_check CHECK (kind IN ('due_soon','overdue','completed','declined','cancelled','commitment_accepted','milestone_submitted','issue_reported','issue_resolved','file_received','survey_response','group_response','response_progress'));
-- statement
CREATE OR REPLACE FUNCTION waitly_touch_activity_notice(p_id uuid,p_kind text) RETURNS void LANGUAGE sql AS $$
 INSERT INTO waitly_notices(outcome_id,kind,created_at)
 SELECT id,p_kind,clock_timestamp() FROM waitly_outcomes
 WHERE id=p_id AND owner_uid IS NOT NULL AND status IN ('pending','in_progress')
 AND p_kind IN ('commitment_accepted','milestone_submitted','issue_reported','issue_resolved','file_received','survey_response','group_response','response_progress')
 ON CONFLICT(outcome_id,kind) DO UPDATE SET created_at=EXCLUDED.created_at,read_at=NULL;
$$;
-- statement
CREATE OR REPLACE FUNCTION waitly_notice_on_tracking() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE k text;
BEGIN
 IF NEW.actor='guest' THEN
  k:=CASE NEW.kind WHEN 'start' THEN 'commitment_accepted' WHEN 'submit' THEN 'milestone_submitted' WHEN 'issue_open' THEN 'issue_reported' WHEN 'issue_resolve' THEN 'issue_resolved' ELSE NULL END;
  IF k IS NOT NULL THEN PERFORM waitly_touch_activity_notice(NEW.outcome_id,k); END IF;
 END IF;
 RETURN NEW;
END; $$;
-- statement
CREATE OR REPLACE FUNCTION waitly_notice_on_file_ready() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.state='ready' AND OLD.state IS DISTINCT FROM NEW.state THEN PERFORM waitly_touch_activity_notice(NEW.outcome_id,'file_received'); END IF;
 RETURN NEW;
END; $$;
-- statement
CREATE OR REPLACE FUNCTION waitly_notice_on_survey_response() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM waitly_touch_activity_notice(NEW.outcome_id,'survey_response');
 RETURN NEW;
END; $$;
-- statement
CREATE OR REPLACE FUNCTION waitly_notice_on_group_response() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status IS DISTINCT FROM NEW.status AND NOT EXISTS(SELECT 1 FROM waitly_surveys WHERE outcome_id=NEW.outcome_id) THEN
  PERFORM waitly_touch_activity_notice(NEW.outcome_id,'group_response');
 END IF;
 RETURN NEW;
END; $$;
-- statement
CREATE OR REPLACE FUNCTION waitly_notice_on_simple_progress() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.mode='request' AND NEW.completion_rule='single' AND NEW.status='in_progress' AND OLD.status IS DISTINCT FROM NEW.status
 AND NOT EXISTS(SELECT 1 FROM waitly_surveys WHERE outcome_id=NEW.id)
 AND NOT EXISTS(SELECT 1 FROM waitly_tracked_projects WHERE outcome_id=NEW.id) THEN
  PERFORM waitly_touch_activity_notice(NEW.id,'response_progress');
 END IF;
 RETURN NEW;
END; $$;
-- statement
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='waitly_notice_tracking_trigger' AND tgrelid='waitly_tracking_events'::regclass) THEN
  CREATE TRIGGER waitly_notice_tracking_trigger AFTER INSERT ON waitly_tracking_events FOR EACH ROW EXECUTE FUNCTION waitly_notice_on_tracking();
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='waitly_notice_file_trigger' AND tgrelid='waitly_files'::regclass) THEN
  CREATE TRIGGER waitly_notice_file_trigger AFTER UPDATE OF state ON waitly_files FOR EACH ROW EXECUTE FUNCTION waitly_notice_on_file_ready();
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='waitly_notice_survey_trigger' AND tgrelid='waitly_survey_responses'::regclass) THEN
  CREATE TRIGGER waitly_notice_survey_trigger AFTER INSERT ON waitly_survey_responses FOR EACH ROW EXECUTE FUNCTION waitly_notice_on_survey_response();
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='waitly_notice_group_response_trigger' AND tgrelid='waitly_participants'::regclass) THEN
  CREATE TRIGGER waitly_notice_group_response_trigger AFTER UPDATE OF status ON waitly_participants FOR EACH ROW EXECUTE FUNCTION waitly_notice_on_group_response();
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='waitly_notice_progress_trigger' AND tgrelid='waitly_outcomes'::regclass) THEN
  CREATE TRIGGER waitly_notice_progress_trigger AFTER UPDATE OF status ON waitly_outcomes FOR EACH ROW EXECUTE FUNCTION waitly_notice_on_simple_progress();
 END IF;
END $$;
-- statement
CREATE OR REPLACE VIEW waitly_visible_notices AS
 SELECT n.id,n.outcome_id,n.kind,n.created_at,n.read_at,o.owner_uid,o.title,o.deadline,o.status
 FROM waitly_notices n JOIN waitly_outcomes o ON o.id=n.outcome_id
 WHERE n.kind=o.status OR n.kind IN ('commitment_accepted','milestone_submitted','issue_reported','issue_resolved','file_received','survey_response','group_response','response_progress')
 OR (o.status IN ('pending','in_progress') AND ((n.kind='due_soon' AND o.deadline>now() AND o.deadline<=now()+interval '24 hours') OR (n.kind='overdue' AND o.deadline<=now())));
-- statement
CREATE TABLE IF NOT EXISTS waitly_followup_health (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 last_scan_at timestamptz NOT NULL,
 last_queued integer NOT NULL CHECK(last_queued>=0)
);
-- statement
CREATE OR REPLACE FUNCTION waitly_scan_followups() RETURNS integer LANGUAGE plpgsql AS $$
DECLARE queued integer;
BEGIN
 PERFORM pg_advisory_xact_lock(821604922);
 queued:=waitly_queue_followups();
 INSERT INTO waitly_followup_health(singleton,last_scan_at,last_queued) VALUES(true,clock_timestamp(),queued)
 ON CONFLICT(singleton) DO UPDATE SET last_scan_at=EXCLUDED.last_scan_at,last_queued=EXCLUDED.last_queued;
 RETURN queued;
END; $$;
COMMIT;
