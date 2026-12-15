BEGIN;
DO $$
DECLARE activity uuid:=gen_random_uuid(); entries integer;
BEGIN
 INSERT INTO waitly_outcomes(id,mode,title,description,deadline,owner_hash,guest_hash,owner_uid)
 VALUES (activity,'request','Original','Original instructions',now()+interval '1 day',repeat('a',64),repeat('b',64),'neon:history-owner');

 UPDATE waitly_outcomes SET status='in_progress' WHERE id=activity;
 UPDATE waitly_outcomes SET title='Original' WHERE id=activity;
 IF EXISTS (SELECT 1 FROM waitly_content_revisions WHERE outcome_id=activity) THEN
  RAISE EXCEPTION 'No-op and status-only updates must not create revisions';
 END IF;

 UPDATE waitly_outcomes
 SET title='Revised',description='Updated instructions',updated_at='2026-12-01T12:34:56.123456Z'
 WHERE id=activity;
 SELECT count(*) INTO entries FROM waitly_content_revisions
 WHERE outcome_id=activity AND previous_title='Original' AND previous_description='Original instructions'
   AND title='Revised' AND description='Updated instructions' AND created_at='2026-12-01T12:34:56.123456Z';
 IF entries<>1 THEN RAISE EXCEPTION 'The first edit must record before and after content at full precision'; END IF;

 UPDATE waitly_outcomes SET description='',updated_at=clock_timestamp() WHERE id=activity;
 IF NOT EXISTS (SELECT 1 FROM waitly_content_revisions
                WHERE outcome_id=activity AND previous_title='Revised' AND previous_description='Updated instructions'
                  AND title='Revised' AND description='') THEN
  RAISE EXCEPTION 'The next edit must use the previously published content';
 END IF;

 DELETE FROM waitly_notices WHERE outcome_id=activity;
 DELETE FROM waitly_outcomes WHERE id=activity;
 IF EXISTS (SELECT 1 FROM waitly_content_revisions WHERE outcome_id=activity) THEN
  RAISE EXCEPTION 'Deleted outcomes must not retain private content history';
 END IF;
END;
$$;
ROLLBACK;
