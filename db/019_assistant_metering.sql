BEGIN;
CREATE TABLE IF NOT EXISTS public.waitly_ai_attempts(
 owner_uid text NOT NULL,
 operation_id uuid NOT NULL,
 generation_id text UNIQUE CHECK(generation_id~'^gen_[A-Za-z0-9]{20,80}$'),
 state text NOT NULL DEFAULT 'reserved' CHECK(state IN ('reserved','awaiting_cost','settled','overrun')),
 created_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz,
 PRIMARY KEY(owner_uid,operation_id),
 FOREIGN KEY(owner_uid,operation_id) REFERENCES public.waitly_spend_reservations(owner_uid,operation_id),
 CHECK((state='reserved')=(generation_id IS NULL)),
 CHECK((state IN ('settled','overrun'))=(finished_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS waitly_ai_one_unresolved ON public.waitly_ai_attempts(owner_uid) WHERE state<>'settled';
CREATE OR REPLACE FUNCTION public.waitly_begin_ai_attempt(p_uid text,p_op uuid,p_estimate bigint) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE result text;
BEGIN
 IF p_uid IS NULL OR p_op IS NULL OR p_estimate IS DISTINCT FROM 100000::bigint THEN RETURN 'invalid'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-ai-attempt:'||p_uid,0));
 IF EXISTS(SELECT 1 FROM waitly_ai_attempts WHERE owner_uid=p_uid AND state<>'settled') THEN RETURN 'pending'; END IF;
 result:=waitly_reserve_spend(p_uid,p_op,p_estimate);
 IF result<>'reserved' THEN RETURN result; END IF;
 INSERT INTO waitly_ai_attempts(owner_uid,operation_id) VALUES(p_uid,p_op);
 RETURN 'reserved';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_attach_ai_generation(p_uid text,p_op uuid,p_gen text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE a waitly_ai_attempts%ROWTYPE;
BEGIN
 IF p_uid IS NULL OR p_gen IS NULL OR p_gen!~'^gen_[A-Za-z0-9]{20,80}$' THEN RETURN 'invalid'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-ai-attempt:'||p_uid,0));
 SELECT * INTO a FROM waitly_ai_attempts WHERE owner_uid=p_uid AND operation_id=p_op FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF a.generation_id=p_gen THEN RETURN 'already_attached'; END IF;
 IF a.state<>'reserved' OR EXISTS(SELECT 1 FROM waitly_ai_attempts WHERE generation_id=p_gen) THEN RETURN 'conflict'; END IF;
 UPDATE waitly_ai_attempts SET generation_id=p_gen,state='awaiting_cost' WHERE owner_uid=p_uid AND operation_id=p_op;
 RETURN 'attached';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_finish_ai_attempt(p_uid text,p_op uuid,p_gen text,p_actual bigint) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE a waitly_ai_attempts%ROWTYPE; result text;
BEGIN
 IF p_uid IS NULL OR p_gen IS NULL OR p_actual IS NULL OR p_actual NOT BETWEEN 0 AND 1000000000000 THEN RETURN 'invalid'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-ai-attempt:'||p_uid,0));
 SELECT * INTO a FROM waitly_ai_attempts WHERE owner_uid=p_uid AND operation_id=p_op FOR UPDATE;
 IF NOT FOUND OR a.generation_id IS DISTINCT FROM p_gen OR a.state='reserved' THEN RETURN 'not_found'; END IF;
 result:=waitly_settle_spend(p_uid,p_op,p_actual);
 IF result IN ('settled','overrun') THEN
  UPDATE waitly_ai_attempts SET state=result,finished_at=now() WHERE owner_uid=p_uid AND operation_id=p_op;
 ELSIF result='already_settled' AND a.state='overrun' THEN RETURN 'overrun';
 END IF;
 RETURN result;
END; $$;
REVOKE ALL ON TABLE public.waitly_ai_attempts FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waitly_begin_ai_attempt(text,uuid,bigint),public.waitly_attach_ai_generation(text,uuid,text),public.waitly_finish_ai_attempt(text,uuid,text,bigint) FROM PUBLIC;
COMMIT;
