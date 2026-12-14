BEGIN;
DO $$
DECLARE o uuid:=gen_random_uuid(); id uuid; h text:=repeat('a',64); uid text:='neon:open-fixture'; i integer;
BEGIN
 INSERT INTO waitly_outcomes(id,mode,title,deadline,owner_hash,guest_hash,owner_uid) VALUES(o,'request','Reusable fixture',now()+interval '1 day',repeat('b',64),h,uid);
 INSERT INTO waitly_open_file_collections(outcome_id) VALUES(o);
 FOR i IN 1..20 LOOP
  id:=gen_random_uuid();
  IF waitly_reserve_file_v3(id,o,h,NULL,'file.pdf','application/pdf',4194304,uid,20,'Student '||i,true)<>'open_reserved' THEN RAISE EXCEPTION 'Free upload rejected %',i; END IF;
  IF NOT waitly_ready_open_file(id,h) THEN RAISE EXCEPTION 'File not ready'; END IF;
 END LOOP;
 IF waitly_reserve_file_v3(gen_random_uuid(),o,h,NULL,'extra.pdf','application/pdf',10,uid,20,'Extra',true)<>'collection_limit' THEN RAISE EXCEPTION '21st file accepted'; END IF;
 IF waitly_reserve_file_v3(gen_random_uuid(),o,h,NULL,'wrong.pdf','application/pdf',10,'neon:other',40,'Wrong',true)<>'not_permitted' THEN RAISE EXCEPTION 'Wrong owner allowed'; END IF;
 IF waitly_reserve_file_v3(gen_random_uuid(),o,repeat('c',64),NULL,'wrong.pdf','application/pdf',10,uid,40,'Wrong',true)<>'not_permitted' THEN RAISE EXCEPTION 'Wrong token allowed'; END IF;
 IF waitly_reserve_file(gen_random_uuid(),o,h,NULL,'legacy.pdf','application/pdf',10) THEN RAISE EXCEPTION 'Legacy reservation bypass'; END IF;
 IF EXISTS(SELECT 1 FROM waitly_files WHERE outcome_id=o) THEN RAISE EXCEPTION 'Private submissions exposed through legacy rows'; END IF;
 id:=gen_random_uuid();
 IF waitly_reserve_file_v3(id,o,h,NULL,'extra.pdf','application/pdf',10,uid,40,'Extra',true)<>'open_reserved' THEN RAISE EXCEPTION 'Paid allowance did not resume'; END IF;
 IF waitly_ready_open_file(id,repeat('c',64)) THEN RAISE EXCEPTION 'Wrong token finalized'; END IF;
 IF NOT waitly_ready_open_file(id,h) THEN RAISE EXCEPTION 'Paid ready failed'; END IF;
 BEGIN UPDATE waitly_outcomes SET status='completed' WHERE waitly_outcomes.id=o; RAISE EXCEPTION 'Shared link completed by recipient'; EXCEPTION WHEN check_violation THEN NULL; END;
 UPDATE waitly_outcomes SET status='cancelled' WHERE waitly_outcomes.id=o;
 IF waitly_reserve_file_v3(gen_random_uuid(),o,h,NULL,'closed.pdf','application/pdf',10,uid,40,'Closed',true)<>'not_permitted' THEN RAISE EXCEPTION 'Closed upload accepted'; END IF;
END $$;
ROLLBACK;
