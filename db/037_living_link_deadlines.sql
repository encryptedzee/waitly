BEGIN;
ALTER TABLE public.waitly_content_revisions
 ADD COLUMN IF NOT EXISTS previous_deadline timestamptz,
 ADD COLUMN IF NOT EXISTS deadline timestamptz;
ALTER TABLE public.waitly_followups ADD COLUMN IF NOT EXISTS scheduled_deadline timestamptz;
ALTER TABLE public.waitly_notices ADD COLUMN IF NOT EXISTS scheduled_deadline timestamptz;

UPDATE public.waitly_followups f SET scheduled_deadline=o.deadline
 FROM public.waitly_outcomes o WHERE o.id=f.outcome_id AND f.scheduled_deadline IS NULL;
UPDATE public.waitly_notices n SET scheduled_deadline=o.deadline
 FROM public.waitly_outcomes o WHERE o.id=n.outcome_id AND n.kind IN ('due_soon','overdue') AND n.scheduled_deadline IS NULL;

CREATE OR REPLACE FUNCTION public.waitly_record_content_revision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO public.waitly_content_revisions(
  outcome_id,previous_title,previous_description,title,description,created_at,previous_deadline,deadline
 ) VALUES (NEW.id,OLD.title,OLD.description,NEW.title,NEW.description,NEW.updated_at,OLD.deadline,NEW.deadline);
 IF OLD.deadline IS DISTINCT FROM NEW.deadline THEN
  UPDATE public.waitly_followups SET state='cancelled',scheduled_deadline=coalesce(scheduled_deadline,OLD.deadline)
  WHERE outcome_id=NEW.id AND state='queued';
  UPDATE public.waitly_notices SET scheduled_deadline=OLD.deadline
  WHERE outcome_id=NEW.id AND kind IN ('due_soon','overdue') AND scheduled_deadline IS NULL;
 END IF;
 RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS waitly_content_revision ON public.waitly_outcomes;
CREATE TRIGGER waitly_content_revision
 AFTER UPDATE OF title,description,deadline ON public.waitly_outcomes
 FOR EACH ROW WHEN (NEW.owner_uid IS NOT NULL AND
  (OLD.title,OLD.description,OLD.deadline) IS DISTINCT FROM (NEW.title,NEW.description,NEW.deadline))
 EXECUTE FUNCTION public.waitly_record_content_revision();

CREATE OR REPLACE FUNCTION public.waitly_notice_on_followup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.state='queued' AND EXISTS (SELECT 1 FROM public.waitly_outcomes
    WHERE id=NEW.outcome_id AND owner_uid IS NOT NULL AND status IN ('pending','in_progress')) THEN
  INSERT INTO public.waitly_notices(outcome_id,kind,created_at,scheduled_deadline)
   VALUES(NEW.outcome_id,NEW.kind,NEW.created_at,NEW.scheduled_deadline)
  ON CONFLICT(outcome_id,kind) DO UPDATE SET
   created_at=EXCLUDED.created_at,read_at=NULL,scheduled_deadline=EXCLUDED.scheduled_deadline
  WHERE waitly_notices.scheduled_deadline IS DISTINCT FROM EXCLUDED.scheduled_deadline;
 END IF;
 RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS waitly_notice_followup_trigger ON public.waitly_followups;
CREATE TRIGGER waitly_notice_followup_trigger
 AFTER INSERT OR UPDATE OF state ON public.waitly_followups
 FOR EACH ROW EXECUTE FUNCTION public.waitly_notice_on_followup();

CREATE OR REPLACE FUNCTION public.waitly_queue_followups() RETURNS integer LANGUAGE sql AS $$
 WITH candidates AS (
  SELECT o.id,o.deadline,CASE WHEN o.deadline<=now() THEN 'overdue' ELSE 'due_soon' END AS kind
  FROM public.waitly_outcomes o
  WHERE o.status IN ('pending','in_progress') AND o.deadline<=now()+interval '24 hours'
  AND NOT EXISTS (SELECT 1 FROM public.waitly_followups f WHERE f.outcome_id=o.id AND f.state='queued'
     AND f.kind=CASE WHEN o.deadline<=now() THEN 'overdue' ELSE 'due_soon' END)
  ORDER BY o.deadline,o.id LIMIT 100 FOR UPDATE OF o SKIP LOCKED
 ), queued AS (
  INSERT INTO public.waitly_followups(outcome_id,kind,scheduled_deadline)
  SELECT id,kind,deadline FROM candidates
  ON CONFLICT(outcome_id,kind) DO UPDATE SET state='queued',created_at=now(),scheduled_deadline=EXCLUDED.scheduled_deadline
  WHERE waitly_followups.state='cancelled'
  RETURNING id
 ) SELECT count(*)::integer FROM queued;
$$;

CREATE OR REPLACE FUNCTION public.waitly_sync_owner_notices(p_owner text) RETURNS void LANGUAGE sql AS $$
 WITH candidates AS (
  SELECT o.id,o.status,o.deadline,o.updated_at,k.kind
  FROM public.waitly_outcomes o
  CROSS JOIN LATERAL (SELECT CASE WHEN o.status IN ('completed','declined','cancelled') THEN o.status
      WHEN o.deadline<=now() THEN 'overdue' ELSE 'due_soon' END AS kind) k
  WHERE o.owner_uid=p_owner
   AND (o.status IN ('completed','declined','cancelled')
     OR (o.status IN ('pending','in_progress') AND o.deadline<=now()+interval '24 hours'))
   AND NOT EXISTS (SELECT 1 FROM public.waitly_notices n WHERE n.outcome_id=o.id AND n.kind=k.kind
     AND (k.kind=o.status OR n.scheduled_deadline=o.deadline))
  ORDER BY o.id FOR UPDATE OF o
 )
 INSERT INTO public.waitly_notices(outcome_id,kind,created_at,scheduled_deadline)
 SELECT id,kind,CASE WHEN kind=status THEN updated_at ELSE now() END,
        CASE WHEN kind IN ('due_soon','overdue') THEN deadline END
 FROM candidates
 ON CONFLICT(outcome_id,kind) DO UPDATE SET
  created_at=EXCLUDED.created_at,read_at=NULL,scheduled_deadline=EXCLUDED.scheduled_deadline
 WHERE EXCLUDED.scheduled_deadline IS NOT NULL
   AND waitly_notices.scheduled_deadline IS DISTINCT FROM EXCLUDED.scheduled_deadline;
$$;

CREATE OR REPLACE VIEW public.waitly_visible_notices AS
 SELECT n.id,n.outcome_id,n.kind,n.created_at,n.read_at,o.owner_uid,o.title,o.deadline,o.status
 FROM public.waitly_notices n JOIN public.waitly_outcomes o ON o.id=n.outcome_id
 WHERE n.kind=o.status OR n.kind IN ('commitment_accepted','milestone_submitted','issue_reported','issue_resolved','file_received','survey_response','group_response','response_progress')
 OR (o.status IN ('pending','in_progress') AND (n.scheduled_deadline IS NULL OR n.scheduled_deadline=o.deadline)
 AND ((n.kind='due_soon' AND o.deadline>now() AND o.deadline<=now()+interval '24 hours') OR (n.kind='overdue' AND o.deadline<=now())));

CREATE OR REPLACE VIEW public.waitly_eligible_push AS
 SELECT n.id AS notice_id,d.endpoint,n.created_at
 FROM public.waitly_visible_notices n
 JOIN public.waitly_push_devices d ON d.owner_uid=n.owner_uid
 WHERE d.enabled AND d.automatic_enabled_at IS NOT NULL
 AND d.last_test_at>=d.updated_at
 AND n.created_at>=d.automatic_enabled_at
 AND n.created_at>now()-interval '48 hours'
 AND n.read_at IS NULL
 AND n.kind IN ('due_soon','overdue','completed','declined','cancelled');
COMMIT;
