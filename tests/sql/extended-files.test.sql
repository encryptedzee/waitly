BEGIN;
DO $$
DECLARE o uuid:=gen_random_uuid(); f uuid:=gen_random_uuid(); h text:=repeat('a',64);
BEGIN
 INSERT INTO waitly_outcomes(id,mode,title,deadline,owner_hash,guest_hash,owner_uid) VALUES(o,'request','File fixture',now()+interval '1 day',repeat('b',64),h,'neon:synthetic-files');
 INSERT INTO waitly_file_requests(outcome_id) VALUES(o);
 IF NOT waitly_file_upload_v2() THEN RAISE EXCEPTION 'Version missing'; END IF;
 IF waitly_reserve_file(gen_random_uuid(),o,repeat('c',64),NULL,'wrong.pdf','application/pdf',1) THEN RAISE EXCEPTION 'Unauthorized reservation'; END IF;
 IF waitly_reserve_file(gen_random_uuid(),o,h,NULL,'oversize.pdf','application/pdf',4194305) THEN RAISE EXCEPTION 'Oversized accepted'; END IF;
 IF NOT waitly_reserve_file(f,o,h,NULL,'test.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document',3500000) THEN RAISE EXCEPTION 'Valid document rejected'; END IF;
 IF NOT waitly_ready_file(f,h) THEN RAISE EXCEPTION 'Ready failed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM waitly_files WHERE id=f AND state='ready' AND byte_size=3500000) THEN RAISE EXCEPTION 'Missing file'; END IF;
 UPDATE waitly_outcomes SET deadline=now()-interval '1 minute' WHERE id=o;
 IF waitly_reserve_file(gen_random_uuid(),o,h,NULL,'late.pdf','application/pdf',10) THEN RAISE EXCEPTION 'Expired request accepted'; END IF;
END $$;
ROLLBACK;
