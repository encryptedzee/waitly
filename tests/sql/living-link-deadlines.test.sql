BEGIN;
DO $$
DECLARE
 activity uuid:=gen_random_uuid();
 original_guest_hash text:=repeat('j',64);
 owner text:='neon:deadline-test';
 first_due timestamptz:=now()+interval '2 hours';
 second_due timestamptz:=now()+interval '3 hours';
 later_due timestamptz:=now()+interval '2 days';
 original_notice uuid;
 endpoint text:='https://example.test/deadline-device';
BEGIN
 INSERT INTO waitly_outcomes(id,mode,title,description,deadline,owner_hash,guest_hash,owner_uid)
 VALUES(activity,'request','Original','Keep this',first_due,repeat('i',64),original_guest_hash,owner);
 PERFORM waitly_queue_followups();
 SELECT id INTO original_notice FROM waitly_notices WHERE outcome_id=activity AND kind='due_soon';
 IF original_notice IS NULL THEN RAISE EXCEPTION 'Initial reminder not queued'; END IF;
 INSERT INTO waitly_push_devices(endpoint,owner_uid,p256dh,auth_key,last_test_at,automatic_enabled_at)
 VALUES(endpoint,owner,'fixture','fixture',now(),now()-interval '1 hour');
 INSERT INTO waitly_push_deliveries(notice_id,endpoint,state) VALUES(original_notice,endpoint,'accepted');
 UPDATE waitly_notices SET read_at=now() WHERE id=original_notice;

 UPDATE waitly_outcomes SET deadline=later_due,updated_at=clock_timestamp() WHERE id=activity;
 IF EXISTS(SELECT 1 FROM waitly_visible_notices WHERE outcome_id=activity)
 OR EXISTS(SELECT 1 FROM waitly_eligible_push WHERE notice_id=original_notice)
 OR EXISTS(SELECT 1 FROM waitly_followups WHERE outcome_id=activity AND state='queued') THEN
  RAISE EXCEPTION 'A deadline edit must hide the old notice and cancel its follow-up';
 END IF;

 UPDATE waitly_outcomes SET deadline=second_due,updated_at=clock_timestamp() WHERE id=activity;
 IF EXISTS(SELECT 1 FROM waitly_visible_notices WHERE outcome_id=activity) THEN
  RAISE EXCEPTION 'An old reminder must not reappear just because the new date is also due soon';
 END IF;
 PERFORM waitly_sync_owner_notices('neon:different-owner');
 IF EXISTS(SELECT 1 FROM waitly_visible_notices WHERE outcome_id=activity) THEN
  RAISE EXCEPTION 'Another owner must not re-arm this reminder';
 END IF;
 PERFORM waitly_sync_owner_notices(owner);
 IF NOT EXISTS(SELECT 1 FROM waitly_visible_notices WHERE outcome_id=activity AND id=original_notice AND read_at IS NULL AND deadline=second_due) THEN
  RAISE EXCEPTION 'Owner inbox refresh must re-arm the reminder for the new date, retaining delivery identity';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM waitly_push_deliveries WHERE notice_id=original_notice AND state='accepted') THEN
  RAISE EXCEPTION 'The affected notice must retain its delivery record';
 END IF;
 UPDATE waitly_notices SET read_at=now() WHERE id=original_notice;
 PERFORM waitly_queue_followups();
 PERFORM waitly_sync_owner_notices(owner);
 IF NOT EXISTS(SELECT 1 FROM waitly_followups WHERE outcome_id=activity AND state='queued' AND scheduled_deadline=second_due)
 OR NOT EXISTS(SELECT 1 FROM waitly_visible_notices WHERE outcome_id=activity AND read_at IS NOT NULL) THEN
  RAISE EXCEPTION 'Cron and inbox should agree on the deadline without resetting a read notice';
 END IF;

 IF NOT EXISTS(SELECT 1 FROM waitly_content_revisions WHERE outcome_id=activity
  AND previous_deadline=first_due AND deadline=later_due)
 OR NOT EXISTS(SELECT 1 FROM waitly_content_revisions WHERE outcome_id=activity
  AND previous_deadline=later_due AND deadline=second_due)
 OR NOT EXISTS(SELECT 1 FROM waitly_outcomes WHERE id=activity AND title='Original' AND description='Keep this' AND guest_hash=original_guest_hash) THEN
  RAISE EXCEPTION 'Deadline revisions must retain before and after values, content and recipient access';
 END IF;
END;
$$;
ROLLBACK;
