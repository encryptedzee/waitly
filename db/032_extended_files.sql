BEGIN;
-- Widen validation without removing or changing existing file rows.
ALTER TABLE waitly_files DROP CONSTRAINT waitly_files_byte_size_check, ADD CONSTRAINT waitly_files_byte_size_check CHECK (byte_size BETWEEN 1 AND 4194304);
ALTER TABLE waitly_files DROP CONSTRAINT waitly_files_media_type_check, ADD CONSTRAINT waitly_files_media_type_check CHECK (media_type IN ('application/pdf','image/png','image/jpeg','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation','text/plain','text/csv'));
CREATE OR REPLACE FUNCTION waitly_reserve_file(p_id uuid,p_outcome uuid,p_hash text,p_position integer,p_filename text,p_media text,p_bytes integer) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE o waitly_outcomes%ROWTYPE; m uuid; member_state text;
BEGIN
 PERFORM pg_advisory_xact_lock(821604921);
 SELECT * INTO o FROM waitly_outcomes WHERE id=p_outcome AND mode='request' AND owner_uid IS NOT NULL FOR UPDATE;
 IF NOT FOUND OR o.status NOT IN ('pending','in_progress') OR o.deadline<=clock_timestamp() THEN RETURN false; END IF;
 IF o.completion_rule='all' THEN
  SELECT id,status INTO m,member_state FROM waitly_participants WHERE outcome_id=o.id AND token_hash=p_hash;
  IF NOT FOUND OR member_state NOT IN ('pending','in_progress') THEN RETURN false; END IF;
 ELSIF o.guest_hash<>p_hash THEN RETURN false; END IF;
 IF p_position IS NULL THEN
  IF NOT EXISTS(SELECT 1 FROM waitly_file_requests WHERE outcome_id=o.id) THEN RETURN false; END IF;
 ELSE
  IF m IS NOT NULL OR NOT EXISTS(SELECT 1 FROM waitly_tracked_projects p JOIN waitly_milestones x ON x.outcome_id=p.outcome_id WHERE p.outcome_id=o.id AND p.accepted_at IS NOT NULL AND x.position=p_position AND x.state IN ('pending','changes')) THEN RETURN false; END IF;
 END IF;
 IF p_bytes NOT BETWEEN 1 AND 4194304 OR (SELECT count(*) FROM waitly_files WHERE outcome_id=o.id)>=40
 OR (SELECT count(*) FROM waitly_files WHERE outcome_id=o.id AND member_id IS NOT DISTINCT FROM m)>=10
 OR (SELECT coalesce(sum(byte_size),0) FROM waitly_files)+p_bytes>67108864
 OR (SELECT count(*) FROM waitly_files)>=300 THEN RETURN false; END IF;
 INSERT INTO waitly_files(id,outcome_id,member_id,milestone_position,filename,media_type,byte_size) VALUES(p_id,o.id,m,p_position,p_filename,p_media,p_bytes);
 RETURN true;
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_file_upload_v2() RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT true $$;
COMMIT;
