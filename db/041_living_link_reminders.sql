BEGIN;
ALTER TABLE public.waitly_outcomes
 ADD COLUMN IF NOT EXISTS reminders_enabled boolean NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS reminder_hours integer NOT NULL DEFAULT 24 CHECK(reminder_hours IN (1,24,48));

CREATE OR REPLACE FUNCTION public.waitly_update_link_reminders(
 p_id uuid,p_owner text,p_version timestamptz,p_enabled boolean,p_hours integer
) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE current_row public.waitly_outcomes%ROWTYPE;
BEGIN
 IF p_owner IS NULL OR p_enabled IS NULL OR p_hours IS NULL OR p_hours NOT IN (1,24,48) THEN RETURN false; END IF;
 SELECT * INTO current_row FROM public.waitly_outcomes
 WHERE id=p_id AND owner_uid=p_owner AND status IN ('pending','in_progress') FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF (current_row.reminders_enabled,current_row.reminder_hours)=(p_enabled,p_hours) THEN RETURN true; END IF;
 IF current_row.updated_at IS DISTINCT FROM p_version THEN RETURN false; END IF;
 UPDATE public.waitly_outcomes SET reminders_enabled=p_enabled,reminder_hours=p_hours,
  updated_at=greatest(clock_timestamp(),updated_at+interval '1 microsecond') WHERE id=p_id;
 UPDATE public.waitly_followups SET state='cancelled' WHERE outcome_id=p_id AND state='queued';
 INSERT INTO public.waitly_events(outcome_id,actor,status,note)
 VALUES(p_id,'owner',current_row.status,'Deadline reminder settings updated by creator');
 RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.waitly_queue_followups() RETURNS integer LANGUAGE sql AS $$
 WITH candidates AS (
  SELECT o.id,o.deadline,CASE WHEN o.deadline<=now() THEN 'overdue' ELSE 'due_soon' END AS kind
  FROM public.waitly_outcomes o
  WHERE o.status IN ('pending','in_progress') AND o.reminders_enabled AND o.deadline<=now()+make_interval(hours=>o.reminder_hours)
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
     OR (o.status IN ('pending','in_progress') AND o.reminders_enabled AND o.deadline<=now()+make_interval(hours=>o.reminder_hours)))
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
 OR (o.status IN ('pending','in_progress') AND o.reminders_enabled AND (n.scheduled_deadline IS NULL OR n.scheduled_deadline=o.deadline)
 AND ((n.kind='due_soon' AND o.deadline>now() AND o.deadline<=now()+make_interval(hours=>o.reminder_hours)) OR (n.kind='overdue' AND o.deadline<=now())));

COMMIT;
