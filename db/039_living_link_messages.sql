BEGIN;
CREATE TABLE IF NOT EXISTS public.waitly_link_messages (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 outcome_id uuid NOT NULL REFERENCES public.waitly_outcomes(id) ON DELETE CASCADE,
 thread_id uuid NOT NULL,
 actor text NOT NULL CHECK(actor IN ('creator','recipient')),
 operation_id uuid NOT NULL,
 body text NOT NULL CHECK(char_length(btrim(body)) BETWEEN 1 AND 2000),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(outcome_id,thread_id,actor,operation_id)
);
CREATE INDEX IF NOT EXISTS waitly_link_messages_history_idx ON public.waitly_link_messages(outcome_id,thread_id,id DESC);
REVOKE ALL ON public.waitly_link_messages FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.waitly_resolve_link_thread(p_id uuid,p_owner text,p_hash text,p_thread uuid)
RETURNS TABLE(thread_id uuid,status text) LANGUAGE sql STABLE AS $$
 SELECT coalesce(m.id,'00000000-0000-0000-0000-000000000000'::uuid),o.status
 FROM public.waitly_outcomes o LEFT JOIN public.waitly_participants m ON m.outcome_id=o.id
   AND (p_owner IS NOT NULL AND m.id=p_thread OR p_owner IS NULL AND m.token_hash=p_hash)
 WHERE o.id=p_id AND o.owner_uid IS NOT NULL AND o.mode='request' AND o.status<>'cancelled'
 AND (
  p_owner IS NOT NULL AND p_hash IS NULL AND o.owner_uid=p_owner
  OR p_owner IS NULL AND p_hash IS NOT NULL AND p_thread IS NULL
     AND (o.completion_rule='all' AND m.id IS NOT NULL OR o.completion_rule='single' AND o.guest_hash=p_hash)
 )
 AND (
  o.completion_rule='all' AND m.id IS NOT NULL
  OR o.completion_rule='single' AND p_thread IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.waitly_surveys s WHERE s.outcome_id=o.id)
     AND NOT EXISTS (SELECT 1 FROM public.waitly_open_file_collections f WHERE f.outcome_id=o.id)
 );
$$;

CREATE OR REPLACE FUNCTION public.waitly_send_link_message(
 p_id uuid,p_owner text,p_hash text,p_thread uuid,p_operation uuid,p_body text
) RETURNS text LANGUAGE plpgsql AS $$
DECLARE access record; sender text; existing text;
BEGIN
 IF p_operation IS NULL OR p_body IS NULL OR char_length(btrim(p_body)) NOT BETWEEN 1 AND 2000 THEN RETURN 'invalid'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.waitly_resolve_link_thread(p_id,p_owner,p_hash,p_thread)) THEN RETURN 'not_found'; END IF;
 PERFORM 1 FROM public.waitly_outcomes WHERE id=p_id FOR UPDATE;
 SELECT * INTO access FROM public.waitly_resolve_link_thread(p_id,p_owner,p_hash,p_thread);
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 sender:=CASE WHEN p_owner IS NULL THEN 'recipient' ELSE 'creator' END;
 SELECT body INTO existing FROM public.waitly_link_messages
 WHERE outcome_id=p_id AND thread_id=access.thread_id AND actor=sender AND operation_id=p_operation;
 IF FOUND THEN RETURN CASE WHEN existing=p_body THEN 'sent' ELSE 'conflict' END; END IF;
 IF access.status NOT IN ('pending','in_progress') THEN RETURN 'closed'; END IF;
 IF (SELECT count(*) FROM public.waitly_link_messages WHERE outcome_id=p_id AND thread_id=access.thread_id)>=200
 THEN RETURN 'full'; END IF;
 INSERT INTO public.waitly_link_messages(outcome_id,thread_id,actor,operation_id,body)
 VALUES(p_id,access.thread_id,sender,p_operation,p_body);
 RETURN 'sent';
END;
$$;
COMMIT;
