BEGIN;
DO $$
DECLARE o uuid:=gen_random_uuid();
BEGIN
 INSERT INTO waitly_outcomes(id,mode,title,deadline,owner_hash,guest_hash,owner_uid) VALUES(o,'request','Media fixture',now()+interval '1 day',repeat('b',64),repeat('a',64),'neon:media-fixture');
 INSERT INTO waitly_presentations(outcome_id,presentation) VALUES(o,jsonb_build_object('kind','offer','fixture',repeat('x',450000)));
 IF NOT waitly_visual_media_v2() THEN RAISE EXCEPTION 'Missing media schema marker'; END IF;
 BEGIN
  UPDATE waitly_presentations SET presentation=jsonb_build_object('fixture',repeat('x',750000)) WHERE outcome_id=o;
  RAISE EXCEPTION 'Oversized page accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
END $$;
ROLLBACK;
