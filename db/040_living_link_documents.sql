BEGIN;
ALTER TABLE public.waitly_content_revisions
 ADD COLUMN IF NOT EXISTS previous_file text,
 ADD COLUMN IF NOT EXISTS file text;
CREATE TABLE IF NOT EXISTS public.waitly_link_documents (
 id uuid PRIMARY KEY,
 outcome_id uuid NOT NULL REFERENCES public.waitly_outcomes(id),
 filename text NOT NULL CHECK(char_length(filename) BETWEEN 1 AND 150),
 byte_size integer NOT NULL CHECK(byte_size BETWEEN 1 AND 4194304),
 state text NOT NULL CHECK(state IN ('reserved','active','retired')),
 expected_version timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX IF NOT EXISTS waitly_link_documents_active_idx ON public.waitly_link_documents(outcome_id) WHERE state='active';
CREATE INDEX IF NOT EXISTS waitly_link_documents_outcome_idx ON public.waitly_link_documents(outcome_id,state);
REVOKE ALL ON public.waitly_link_documents FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.waitly_can_use_link_document(p_id uuid,p_owner text,p_hash text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(
  SELECT 1 FROM public.waitly_outcomes o WHERE o.id=p_id AND o.mode='request'
   AND o.owner_uid IS NOT NULL AND o.status<>'cancelled'
   AND (o.completion_rule='all' OR (
    NOT EXISTS (SELECT 1 FROM public.waitly_surveys s WHERE s.outcome_id=o.id)
    AND NOT EXISTS (SELECT 1 FROM public.waitly_open_file_collections f WHERE f.outcome_id=o.id)))
   AND (p_owner IS NOT NULL AND p_hash IS NULL AND o.owner_uid=p_owner
    OR p_owner IS NULL AND p_hash IS NOT NULL AND (
     o.completion_rule='single' AND o.guest_hash=p_hash
     OR o.completion_rule='all' AND EXISTS(SELECT 1 FROM public.waitly_participants p WHERE p.outcome_id=o.id AND p.token_hash=p_hash)))
 );
$$;

CREATE OR REPLACE FUNCTION public.waitly_reserve_link_document(
 p_doc uuid,p_id uuid,p_owner text,p_version timestamptz,p_filename text,p_size integer
) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 IF p_owner IS NULL OR NOT public.waitly_can_use_link_document(p_id,p_owner,NULL) THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(821604924);
 PERFORM 1 FROM public.waitly_outcomes WHERE id=p_id AND owner_uid=p_owner AND updated_at=p_version
 AND status IN ('pending','in_progress') FOR UPDATE;
 IF NOT FOUND OR (SELECT count(*) FROM public.waitly_link_documents)>=500 OR
  (SELECT coalesce(sum(byte_size),0) FROM public.waitly_link_documents)+p_size>134217728
 OR (SELECT count(*) FROM public.waitly_link_documents d JOIN public.waitly_outcomes o ON o.id=d.outcome_id
     WHERE o.owner_uid=p_owner AND d.state='reserved')>=8 THEN RETURN false; END IF;
 INSERT INTO public.waitly_link_documents(id,outcome_id,filename,byte_size,state,expected_version)
 VALUES(p_doc,p_id,p_filename,p_size,'reserved',p_version);
 RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.waitly_publish_link_document(
 p_id uuid,p_owner text,p_version timestamptz,p_doc uuid
) RETURNS TABLE(ok boolean,retired uuid) LANGUAGE plpgsql AS $$
DECLARE link public.waitly_outcomes%ROWTYPE; previous public.waitly_link_documents%ROWTYPE;
 replacement public.waitly_link_documents%ROWTYPE; changed_at timestamptz;
BEGIN
 IF p_owner IS NULL OR NOT public.waitly_can_use_link_document(p_id,p_owner,NULL) THEN
  RETURN QUERY SELECT false,NULL::uuid; RETURN;
 END IF;
 SELECT * INTO link FROM public.waitly_outcomes WHERE id=p_id AND owner_uid=p_owner
 AND updated_at=p_version AND status IN ('pending','in_progress') FOR UPDATE;
 IF NOT FOUND THEN RETURN QUERY SELECT false,NULL::uuid; RETURN; END IF;
 SELECT * INTO previous FROM public.waitly_link_documents WHERE outcome_id=p_id AND state='active';
 IF p_doc IS NOT NULL THEN
  SELECT * INTO replacement FROM public.waitly_link_documents
   WHERE id=p_doc AND outcome_id=p_id AND state='reserved' AND expected_version=p_version FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT false,NULL::uuid; RETURN; END IF;
 ELSIF previous.id IS NULL THEN RETURN QUERY SELECT true,NULL::uuid; RETURN;
 END IF;
 UPDATE public.waitly_link_documents SET state='retired' WHERE id=previous.id;
 UPDATE public.waitly_link_documents SET state='active' WHERE id=replacement.id;
 UPDATE public.waitly_outcomes SET updated_at=greatest(clock_timestamp(),updated_at+interval '1 microsecond') WHERE id=p_id
  RETURNING updated_at INTO changed_at;
 INSERT INTO public.waitly_content_revisions(
  outcome_id,previous_title,previous_description,title,description,previous_deadline,deadline,created_at,previous_file,file
 ) VALUES(p_id,link.title,link.description,link.title,link.description,link.deadline,link.deadline,changed_at,previous.filename,replacement.filename);
 INSERT INTO public.waitly_events(outcome_id,actor,status,note)
 VALUES(p_id,'owner',link.status,'Supporting document updated by creator');
 RETURN QUERY SELECT true,previous.id;
END;
$$;
COMMIT;
