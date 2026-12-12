BEGIN;
-- Sandbox evidence is structurally separate from live subscription receipts.
CREATE TABLE IF NOT EXISTS public.waitly_payment_test_settings(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO public.waitly_payment_test_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.waitly_payment_test_attempts(
 id uuid PRIMARY KEY,owner_uid text NOT NULL CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 plan text NOT NULL CHECK(plan IN ('pro','business')),price_id text NOT NULL CHECK(price_id~'^pri_[a-z0-9]{26}$'),
 amount_minor integer NOT NULL CHECK((plan='pro' AND amount_minor=900) OR (plan='business' AND amount_minor=2900)),
 status text NOT NULL CHECK(status IN ('creating','ready','verified','cancelled','review_required')),
 transaction_id text UNIQUE CHECK(transaction_id~'^txn_[a-z0-9]{26}$'),
 subscription_id text CHECK(subscription_id~'^sub_[a-z0-9]{26}$'),
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 verified_at timestamptz, last_event_at timestamptz,
 CHECK(status NOT IN ('ready','verified','cancelled') OR transaction_id IS NOT NULL),
 CHECK((status='verified')=(verified_at IS NOT NULL AND subscription_id IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS waitly_payment_test_open ON public.waitly_payment_test_attempts(owner_uid) WHERE status IN ('creating','ready','review_required');
CREATE INDEX IF NOT EXISTS waitly_payment_test_owner ON public.waitly_payment_test_attempts(owner_uid,created_at DESC);
CREATE TABLE IF NOT EXISTS public.waitly_payment_test_events(
 event_id text PRIMARY KEY CHECK(event_id~'^evt_[a-z0-9]{26}$'),
 attempt_id uuid NOT NULL REFERENCES public.waitly_payment_test_attempts(id),
 kind text NOT NULL CHECK(kind IN ('transaction.completed','transaction.payment_failed','transaction.canceled')),
 digest text NOT NULL CHECK(digest~'^[a-f0-9]{64}$'),occurred_at timestamptz NOT NULL,received_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION public.waitly_payment_test_enabled() RETURNS boolean
LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT COALESCE((SELECT enabled FROM waitly_payment_test_settings WHERE singleton),false);
$$;
CREATE OR REPLACE FUNCTION public.waitly_payment_test_start(p_uid text,p_id uuid,p_plan text,p_price text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE e boolean;
BEGIN
 IF p_uid IS NULL OR p_id IS NULL OR p_plan IS NULL OR p_plan NOT IN ('pro','business') OR p_price IS NULL OR p_price!~'^pri_[a-z0-9]{26}$' THEN RETURN 'invalid'; END IF;
 SELECT enabled INTO e FROM waitly_payment_test_settings WHERE singleton FOR SHARE;
 IF e IS DISTINCT FROM true THEN RETURN 'disabled'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-payment-test:'||p_uid,0));
 IF EXISTS(SELECT 1 FROM waitly_payment_test_attempts WHERE owner_uid=p_uid AND status IN ('creating','ready','review_required')) THEN RETURN 'pending'; END IF;
 IF (SELECT count(*) FROM waitly_payment_test_attempts WHERE owner_uid=p_uid)>=10 THEN RETURN 'limit'; END IF;
 INSERT INTO waitly_payment_test_attempts(id,owner_uid,plan,price_id,amount_minor,status)
 VALUES(p_id,p_uid,p_plan,p_price,CASE WHEN p_plan='pro' THEN 900 ELSE 2900 END,'creating');
 RETURN 'started';
END; $$;
-- An uncertain provider create never permits an automatic second create.
CREATE OR REPLACE FUNCTION public.waitly_payment_test_attach(p_uid text,p_id uuid,p_txn text) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF p_txn IS NULL OR p_txn!~'^txn_[a-z0-9]{26}$' THEN RETURN false; END IF;
 UPDATE waitly_payment_test_attempts SET transaction_id=p_txn,status='ready',updated_at=now()
 WHERE owner_uid=p_uid AND id=p_id AND status='creating';
 RETURN FOUND;
EXCEPTION WHEN unique_violation THEN RETURN false;
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_payment_test_uncertain(p_uid text,p_id uuid) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 UPDATE waitly_payment_test_attempts SET status='review_required',updated_at=now()
 WHERE owner_uid=p_uid AND id=p_id AND status='creating'; RETURN FOUND;
END; $$;
-- Only trusted server-side provider reads may call this. A browser cannot
-- supply a transaction ID, status, price, amount, or subscription ID.
CREATE OR REPLACE FUNCTION public.waitly_payment_test_verify(p_uid text,p_id uuid,p_txn text,p_state text,p_sub text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE a waitly_payment_test_attempts%ROWTYPE; e boolean;
BEGIN
 SELECT enabled INTO e FROM waitly_payment_test_settings WHERE singleton FOR SHARE;
 IF e IS DISTINCT FROM true THEN RETURN 'disabled'; END IF;
 SELECT * INTO a FROM waitly_payment_test_attempts WHERE owner_uid=p_uid AND id=p_id AND transaction_id=p_txn FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF a.status='verified' THEN RETURN 'verified'; END IF;
 IF a.status<>'ready' THEN RETURN 'conflict'; END IF;
 IF p_state='completed' AND p_sub IS NOT NULL AND p_sub~'^sub_[a-z0-9]{26}$' THEN
  UPDATE waitly_payment_test_attempts SET status='verified',subscription_id=p_sub,verified_at=now(),updated_at=now() WHERE id=a.id;
  RETURN 'verified';
 ELSIF p_state='canceled' THEN
  UPDATE waitly_payment_test_attempts SET status='cancelled',updated_at=now() WHERE id=a.id;
  RETURN 'cancelled';
 ELSIF p_state IN ('draft','ready','paid','past_due','billed') THEN RETURN 'pending';
 END IF;
 RETURN 'invalid';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_payment_test_event(p_event text,p_txn text,p_kind text,p_digest text,p_occurred timestamptz) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE a uuid; old waitly_payment_test_events%ROWTYPE; inserted text;
BEGIN
 IF NOT waitly_payment_test_enabled() THEN RETURN 'disabled'; END IF;
 IF p_event IS NULL OR p_event!~'^evt_[a-z0-9]{26}$' OR p_txn IS NULL OR p_txn!~'^txn_[a-z0-9]{26}$' OR p_kind IS NULL OR p_kind NOT IN ('transaction.completed','transaction.payment_failed','transaction.canceled') OR p_digest IS NULL OR p_digest!~'^[a-f0-9]{64}$' OR p_occurred IS NULL OR NOT isfinite(p_occurred) THEN RETURN 'invalid'; END IF;
 SELECT id INTO a FROM waitly_payment_test_attempts WHERE transaction_id=p_txn FOR UPDATE;
 IF NOT FOUND THEN RETURN 'unknown'; END IF;
 SELECT * INTO old FROM waitly_payment_test_events WHERE event_id=p_event;
 IF FOUND THEN RETURN CASE WHEN old.attempt_id=a AND old.kind=p_kind AND old.digest=p_digest AND old.occurred_at=p_occurred THEN 'duplicate' ELSE 'conflict' END; END IF;
 IF (SELECT count(*) FROM waitly_payment_test_events WHERE attempt_id=a)>=50 THEN RETURN 'limit'; END IF;
 INSERT INTO waitly_payment_test_events(event_id,attempt_id,kind,digest,occurred_at) VALUES(p_event,a,p_kind,p_digest,p_occurred) ON CONFLICT DO NOTHING RETURNING event_id INTO inserted;
 IF inserted IS NULL THEN RETURN 'conflict'; END IF;
 UPDATE waitly_payment_test_attempts SET last_event_at=GREATEST(last_event_at,p_occurred) WHERE id=a;
 RETURN 'recorded';
END; $$;
REVOKE ALL ON TABLE public.waitly_payment_test_settings,public.waitly_payment_test_attempts,public.waitly_payment_test_events FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waitly_payment_test_enabled(),public.waitly_payment_test_start(text,uuid,text,text),public.waitly_payment_test_attach(text,uuid,text),public.waitly_payment_test_uncertain(text,uuid),public.waitly_payment_test_verify(text,uuid,text,text,text),public.waitly_payment_test_event(text,text,text,text,timestamptz) FROM PUBLIC;
COMMIT;
