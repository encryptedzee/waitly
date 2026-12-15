BEGIN;
DO $$
DECLARE
 activity uuid:=gen_random_uuid();
 document uuid:=gen_random_uuid();
 replacement uuid:=gen_random_uuid();
 owner text:='neon:workspace-owner';
 version timestamptz;
 result record;
BEGIN
 INSERT INTO waitly_outcomes(id,mode,title,deadline,owner_hash,guest_hash,owner_uid)
 VALUES(activity,'request','Workspace fixture',now()+interval '2 hours',repeat('4',64),repeat('5',64),owner)
 RETURNING updated_at INTO version;

 IF NOT waitly_can_use_link_document(activity,NULL,repeat('5',64))
 OR waitly_can_use_link_document(activity,NULL,repeat('6',64))
 OR waitly_can_use_link_document(activity,'neon:other',NULL) THEN
  RAISE EXCEPTION 'Supporting documents must remain private to the same link';
 END IF;
 IF NOT waitly_reserve_link_document(document,activity,owner,version,'original.pdf',300) THEN RAISE EXCEPTION 'Cannot reserve first document'; END IF;
 SELECT * INTO result FROM waitly_publish_link_document(activity,owner,version,document);
 IF NOT result.ok OR result.retired IS NOT NULL THEN RAISE EXCEPTION 'Cannot publish first document'; END IF;
 SELECT updated_at INTO version FROM waitly_outcomes WHERE id=activity;
 IF NOT waitly_reserve_link_document(replacement,activity,owner,version,'updated.pdf',400) THEN RAISE EXCEPTION 'Cannot reserve replacement'; END IF;
 SELECT * INTO result FROM waitly_publish_link_document(activity,owner,version,replacement);
 IF NOT result.ok OR result.retired<>document THEN RAISE EXCEPTION 'Replacing must retire only the old document'; END IF;
 IF NOT EXISTS (SELECT 1 FROM waitly_content_revisions WHERE outcome_id=activity AND previous_file='original.pdf' AND file='updated.pdf') THEN
  RAISE EXCEPTION 'The document change must be in link history';
 END IF;
 SELECT updated_at INTO version FROM waitly_outcomes WHERE id=activity;
 SELECT * INTO result FROM waitly_publish_link_document(activity,owner,version,NULL);
 IF NOT result.ok OR result.retired<>replacement OR EXISTS (SELECT 1 FROM waitly_link_documents WHERE outcome_id=activity AND state='active') THEN
  RAISE EXCEPTION 'Removal must stop distribution of the previous document';
 END IF;

 PERFORM waitly_sync_owner_notices(owner);
 IF NOT EXISTS(SELECT 1 FROM waitly_visible_notices WHERE outcome_id=activity AND kind='due_soon') THEN RAISE EXCEPTION 'Default reminder should use 24 hours'; END IF;
 SELECT updated_at INTO version FROM waitly_outcomes WHERE id=activity;
 IF waitly_update_link_reminders(activity,'neon:other',version,false,24) THEN RAISE EXCEPTION 'Another owner cannot change reminders'; END IF;
 IF NOT waitly_update_link_reminders(activity,owner,version,true,1) THEN RAISE EXCEPTION 'Cannot reduce reminder window'; END IF;
 IF EXISTS(SELECT 1 FROM waitly_visible_notices WHERE outcome_id=activity AND kind='due_soon') THEN RAISE EXCEPTION 'One-hour window must hide a two-hour notice'; END IF;
 IF waitly_update_link_reminders(activity,owner,version,false,48) THEN RAISE EXCEPTION 'Stale setting overwrote the active setting'; END IF;
 SELECT updated_at INTO version FROM waitly_outcomes WHERE id=activity;
 IF NOT waitly_update_link_reminders(activity,owner,version,false,48) THEN RAISE EXCEPTION 'Cannot disable reminders'; END IF;
 PERFORM waitly_queue_followups();
 PERFORM waitly_sync_owner_notices(owner);
 IF EXISTS(SELECT 1 FROM waitly_visible_notices WHERE outcome_id=activity AND kind='due_soon')
 OR EXISTS(SELECT 1 FROM waitly_followups WHERE outcome_id=activity AND state='queued') THEN RAISE EXCEPTION 'Disabled reminders must stay inactive'; END IF;
END;
$$;
ROLLBACK;
