BEGIN;
-- Separate dropbox rows from legacy recipient-visible file storage.
CREATE TABLE IF NOT EXISTS public.waitly_open_file_collections(
 outcome_id uuid PRIMARY KEY REFERENCES public.waitly_outcomes(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.waitly_open_files(
 id uuid PRIMARY KEY,
 outcome_id uuid NOT NULL REFERENCES public.waitly_open_file_collections(outcome_id) ON DELETE CASCADE,
 submitter text NOT NULL CHECK(char_length(submitter) BETWEEN 1 AND 120),
 filename text NOT NULL CHECK(char_length(filename) BETWEEN 1 AND 150),
 media_type text NOT NULL CHECK(media_type IN ('application/pdf','image/png','image/jpeg','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.openxmlformats-officedocument.presentationml.presentation','text/plain','text/csv')),
 byte_size integer NOT NULL CHECK(byte_size BETWEEN 1 AND 4194304),
 state text NOT NULL DEFAULT 'reserved' CHECK(state IN ('reserved','ready')),
 created_at timestamptz NOT NULL DEFAULT now(),
 ready_at timestamptz
);
CREATE INDEX IF NOT EXISTS waitly_open_files_outcome_idx ON public.waitly_open_files(outcome_id,created_at);
REVOKE ALL ON public.waitly_open_files,public.waitly_open_file_collections FROM PUBLIC;
CREATE OR REPLACE FUNCTION public.waitly_file_limits_v3() RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT true $$;
-- The authenticated service derives the owner and allowance from the verified
-- account. Serialize all file reservations (including legacy callers).
CREATE OR REPLACE FUNCTION public.waitly_reserve_file_v3(p_id uuid,p_outcome uuid,p_hash text,p_position integer,p_filename text,p_media text,p_bytes integer,p_owner text,p_limit integer,p_submitter text,p_allow_open boolean) RETURNS text LANGUAGE plpgsql AS $$
DECLARE o waitly_outcomes%ROWTYPE; m uuid; member_state text; is_open boolean;
BEGIN
 PERFORM pg_advisory_xact_lock(821604921);
 SELECT * INTO o FROM waitly_outcomes WHERE id=p_outcome AND mode='request' AND owner_uid=p_owner FOR UPDATE;
 IF NOT FOUND OR o.status NOT IN ('pending','in_progress') OR o.deadline<=clock_timestamp() OR p_limit NOT IN (20,40) THEN RETURN 'not_permitted'; END IF;
 SELECT EXISTS(SELECT 1 FROM waitly_open_file_collections WHERE outcome_id=o.id) INTO is_open;
 IF is_open THEN
  IF NOT p_allow_open OR o.completion_rule<>'single' OR o.guest_hash<>p_hash OR p_position IS NOT NULL OR p_submitter IS NULL OR char_length(btrim(p_submitter)) NOT BETWEEN 1 AND 120 THEN RETURN 'not_permitted'; END IF;
 ELSE
  IF o.completion_rule='all' THEN
   SELECT id,status INTO m,member_state FROM waitly_participants WHERE outcome_id=o.id AND token_hash=p_hash;
   IF NOT FOUND OR member_state NOT IN ('pending','in_progress') THEN RETURN 'not_permitted'; END IF;
  ELSIF o.guest_hash<>p_hash THEN RETURN 'not_permitted'; END IF;
  IF p_position IS NULL THEN
   IF NOT EXISTS(SELECT 1 FROM waitly_file_requests WHERE outcome_id=o.id) THEN RETURN 'not_permitted'; END IF;
  ELSE
   IF m IS NOT NULL OR NOT EXISTS(SELECT 1 FROM waitly_tracked_projects p JOIN waitly_milestones x ON x.outcome_id=p.outcome_id WHERE p.outcome_id=o.id AND p.accepted_at IS NOT NULL AND x.position=p_position AND x.state IN ('pending','changes')) THEN RETURN 'not_permitted'; END IF;
  END IF;
 END IF;
 IF (SELECT count(*) FROM waitly_files WHERE outcome_id=o.id)+(SELECT count(*) FROM waitly_open_files WHERE outcome_id=o.id)>=p_limit THEN RETURN 'collection_limit'; END IF;
 IF p_bytes NOT BETWEEN 1 AND 4194304 OR (NOT is_open AND (SELECT count(*) FROM waitly_files WHERE outcome_id=o.id AND member_id IS NOT DISTINCT FROM m)>=10)
 OR (SELECT coalesce(sum(byte_size),0) FROM waitly_files)+(SELECT coalesce(sum(byte_size),0) FROM waitly_open_files)+p_bytes>268435456
 OR (SELECT count(*) FROM waitly_files)+(SELECT count(*) FROM waitly_open_files)>=300 THEN RETURN 'storage_limit'; END IF;
 IF is_open THEN
  INSERT INTO waitly_open_files(id,outcome_id,submitter,filename,media_type,byte_size) VALUES(p_id,o.id,btrim(p_submitter),p_filename,p_media,p_bytes);
  RETURN 'open_reserved';
 END IF;
 INSERT INTO waitly_files(id,outcome_id,member_id,milestone_position,filename,media_type,byte_size) VALUES(p_id,o.id,m,p_position,p_filename,p_media,p_bytes);
 RETURN 'reserved';
END; $$;
-- Legacy deployments cannot write an open dropbox or bypass the Free cap.
CREATE OR REPLACE FUNCTION public.waitly_reserve_file(p_id uuid,p_outcome uuid,p_hash text,p_position integer,p_filename text,p_media text,p_bytes integer) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE owner_id text;
BEGIN
 SELECT owner_uid INTO owner_id FROM waitly_outcomes WHERE id=p_outcome;
 RETURN waitly_reserve_file_v3(p_id,p_outcome,p_hash,p_position,p_filename,p_media,p_bytes,owner_id,20,NULL,false)='reserved';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_ready_open_file(p_id uuid,p_hash text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE f waitly_open_files%ROWTYPE; o waitly_outcomes%ROWTYPE;
BEGIN
 SELECT * INTO f FROM waitly_open_files WHERE id=p_id;
 IF NOT FOUND OR f.state<>'reserved' THEN RETURN false; END IF;
 SELECT * INTO o FROM waitly_outcomes WHERE id=f.outcome_id FOR UPDATE;
 IF NOT FOUND OR o.completion_rule<>'single' OR o.guest_hash<>p_hash OR o.status NOT IN ('pending','in_progress') OR o.deadline<=clock_timestamp() THEN RETURN false; END IF;
 UPDATE waitly_open_files SET state='ready',ready_at=now() WHERE id=f.id AND state='reserved';
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE waitly_outcomes SET updated_at=now() WHERE id=o.id;
 RETURN true;
END; $$;
-- Guard shared-link lifecycle even on old app versions. Organizers can cancel;
-- a recipient cannot complete/decline the collection for everybody.
CREATE OR REPLACE FUNCTION public.waitly_guard_open_file_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status<>'cancelled' AND EXISTS(SELECT 1 FROM waitly_open_file_collections WHERE outcome_id=NEW.id) THEN
  RAISE EXCEPTION 'Open file collections can only be closed by their organizer' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END; $$;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='waitly_guard_open_file_status_trigger' AND tgrelid='public.waitly_outcomes'::regclass) THEN
  CREATE TRIGGER waitly_guard_open_file_status_trigger BEFORE UPDATE OF status ON public.waitly_outcomes FOR EACH ROW EXECUTE FUNCTION public.waitly_guard_open_file_status();
 END IF;
END $$;
COMMIT;
