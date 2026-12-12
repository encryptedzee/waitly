BEGIN;
-- Private, closed commercial pilot. No real provider call from SQL.
CREATE TABLE IF NOT EXISTS public.waitly_live_checkout_settings(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 checkout_enabled boolean NOT NULL DEFAULT false,
 portal_enabled boolean NOT NULL DEFAULT false,
 watch_enabled boolean NOT NULL DEFAULT false
);
INSERT INTO public.waitly_live_checkout_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.waitly_live_checkout_attempts(
 id uuid PRIMARY KEY,owner_uid text NOT NULL UNIQUE CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 plan text NOT NULL CHECK(plan IN ('pro','business')),price_id text NOT NULL CHECK(price_id~'^pri_[a-z0-9]{26}$'),
 email_proof text NOT NULL CHECK(email_proof~'^[a-f0-9]{64}$'),
 status text NOT NULL CHECK(status IN ('creating','ready','bound','cancelled','review_required')),
 transaction_id text UNIQUE CHECK(transaction_id~'^txn_[a-z0-9]{26}$'),
 subscription_id text UNIQUE REFERENCES public.waitly_paddle_bindings(subscription_id),
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(status NOT IN ('ready','bound','cancelled') OR transaction_id IS NOT NULL),
 CHECK((status='bound')=(subscription_id IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS public.waitly_paddle_watch(
 job_key text PRIMARY KEY,kind text NOT NULL CHECK(kind IN ('bind','discover','inspect')),
 attempt_id uuid REFERENCES public.waitly_live_checkout_attempts(id),
 subscription_id text REFERENCES public.waitly_paddle_bindings(subscription_id),
 transaction_id text UNIQUE CHECK(transaction_id~'^txn_[a-z0-9]{26}$'),
 next_at timestamptz NOT NULL DEFAULT now(),lease uuid UNIQUE,lease_until timestamptz,
 last_checked timestamptz,last_status text NOT NULL DEFAULT 'pending' CHECK(last_status IN ('pending','failed','bound','cancelled','discovered','awaiting_settlement','imported','reversed','renewal_stopped','review_required')),
 evidence text CHECK(evidence~'^[a-f0-9]{64}$'),gross_minor integer CHECK(gross_minor IN (900,2900)),provider_net_minor integer CHECK(provider_net_minor BETWEEN 0 AND gross_minor),
 starts_at timestamptz,ends_at timestamptz,
 CHECK((lease IS NULL)=(lease_until IS NULL)),
 CHECK((kind='bind' AND attempt_id IS NOT NULL AND subscription_id IS NULL AND transaction_id IS NULL AND job_key='bind:'||attempt_id::text)
 OR (kind='discover' AND attempt_id IS NULL AND subscription_id IS NOT NULL AND transaction_id IS NULL AND job_key='discover:'||subscription_id)
 OR (kind='inspect' AND attempt_id IS NULL AND subscription_id IS NOT NULL AND transaction_id IS NOT NULL AND job_key='inspect:'||transaction_id))
);
CREATE INDEX IF NOT EXISTS waitly_paddle_watch_due ON public.waitly_paddle_watch(next_at);
CREATE TABLE IF NOT EXISTS public.waitly_paddle_settlement_approvals(
 transaction_id text PRIMARY KEY REFERENCES public.waitly_paddle_watch(transaction_id),
 evidence text NOT NULL CHECK(evidence~'^[a-f0-9]{64}$'),
 settlement_digest text NOT NULL UNIQUE CHECK(settlement_digest~'^[a-f0-9]{64}$'),
 net_minor integer NOT NULL CHECK(net_minor BETWEEN 0 AND 2900),
 other_minor integer NOT NULL CHECK(other_minor BETWEEN 0 AND 2900),
 approved_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.waitly_paddle_watch_days(
 run_date date PRIMARY KEY,claims integer NOT NULL CHECK(claims BETWEEN 1 AND 24)
);
CREATE OR REPLACE FUNCTION public.waitly_live_checkout_allowed() RETURNS boolean
LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT COALESCE((SELECT checkout_enabled AND watch_enabled AND portal_enabled FROM waitly_live_checkout_settings WHERE singleton),false)
 AND COALESCE((SELECT enabled FROM waitly_paddle_reconcile_settings WHERE singleton),false)
 AND COALESCE((SELECT receipt_import_enabled FROM waitly_billing_settings WHERE singleton),false)
 AND COALESCE((SELECT paid_entitlements_enabled FROM waitly_commercial_settings WHERE singleton),false);
$$;
CREATE OR REPLACE FUNCTION public.waitly_live_checkout_start(p_uid text,p_id uuid,p_plan text,p_price text,p_email text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF p_uid IS NULL OR p_id IS NULL OR p_plan IS NULL OR p_plan NOT IN ('pro','business') OR p_price IS NULL OR p_price!~'^pri_[a-z0-9]{26}$' OR p_email IS NULL OR p_email!~'^[a-f0-9]{64}$' THEN RETURN 'invalid'; END IF;
 PERFORM 1 FROM waitly_live_checkout_settings WHERE singleton FOR SHARE;
 IF NOT waitly_live_checkout_allowed() THEN RETURN 'disabled'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-live-checkout',0));
 IF EXISTS(SELECT 1 FROM waitly_live_checkout_attempts WHERE owner_uid=p_uid) OR EXISTS(SELECT 1 FROM waitly_paddle_bindings WHERE owner_uid=p_uid) OR EXISTS(SELECT 1 FROM waitly_account_subscriptions WHERE owner_uid=p_uid) THEN RETURN 'existing'; END IF;
 IF (SELECT count(*) FROM waitly_live_checkout_attempts)>=20 THEN RETURN 'limit'; END IF;
 IF EXISTS(SELECT 1 FROM waitly_payment_test_attempts WHERE price_id=p_price) THEN RETURN 'sandbox'; END IF;
 INSERT INTO waitly_live_checkout_attempts(id,owner_uid,plan,price_id,email_proof,status) VALUES(p_id,p_uid,p_plan,p_price,p_email,'creating');
 RETURN 'started';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_live_checkout_attach(p_uid text,p_id uuid,p_txn text) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF p_txn IS NULL OR p_txn!~'^txn_[a-z0-9]{26}$' OR EXISTS(SELECT 1 FROM waitly_payment_test_attempts WHERE transaction_id=p_txn) THEN RETURN false; END IF;
 UPDATE waitly_live_checkout_attempts SET transaction_id=p_txn,status='ready',updated_at=now() WHERE id=p_id AND owner_uid=p_uid AND status='creating';
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO waitly_paddle_watch(job_key,kind,attempt_id) VALUES('bind:'||p_id::text,'bind',p_id) ON CONFLICT DO NOTHING;
 RETURN true;
EXCEPTION WHEN unique_violation THEN RETURN false;
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_live_checkout_uncertain(p_uid text,p_id uuid) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 UPDATE waitly_live_checkout_attempts SET status='review_required',updated_at=now() WHERE id=p_id AND owner_uid=p_uid AND status='creating';RETURN FOUND;
END; $$;
-- Only authenticated provider evidence readers may execute this.
CREATE OR REPLACE FUNCTION public.waitly_live_checkout_bind(p_uid text,p_id uuid,p_txn text,p_sub text,p_customer text,p_evidence text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE a waitly_live_checkout_attempts%ROWTYPE; r text;
BEGIN
 SELECT * INTO a FROM waitly_live_checkout_attempts WHERE id=p_id AND owner_uid=p_uid AND transaction_id=p_txn FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF a.status='bound' THEN RETURN CASE WHEN a.subscription_id=p_sub AND EXISTS(SELECT 1 FROM waitly_paddle_bindings b WHERE b.subscription_id=p_sub AND b.customer_id=p_customer AND b.checkout_evidence=p_evidence) THEN 'bound' ELSE 'conflict' END; END IF;
 IF a.status<>'ready' THEN RETURN 'conflict'; END IF;
 r:=waitly_paddle_bind(a.owner_uid,p_sub,p_customer,p_txn,a.plan,a.price_id,p_evidence);
 IF r NOT IN ('bound','duplicate') THEN RETURN r; END IF;
 UPDATE waitly_live_checkout_attempts SET status='bound',subscription_id=p_sub,updated_at=now() WHERE id=a.id;
 INSERT INTO waitly_paddle_watch(job_key,kind,subscription_id) VALUES('discover:'||p_sub,'discover',p_sub) ON CONFLICT DO NOTHING;
 INSERT INTO waitly_paddle_watch(job_key,kind,subscription_id,transaction_id) VALUES('inspect:'||p_txn,'inspect',p_sub,p_txn) ON CONFLICT DO NOTHING;
 RETURN 'bound';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_paddle_watch_claim(p_lease uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE j waitly_paddle_watch%ROWTYPE; d date:=(now() AT TIME ZONE 'UTC')::date; n integer;
BEGIN
 IF p_lease IS NULL OR NOT EXISTS(SELECT 1 FROM waitly_live_checkout_settings WHERE singleton AND watch_enabled FOR SHARE) THEN RETURN jsonb_build_object('status','disabled'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-paddle-watch',0));
 INSERT INTO waitly_paddle_watch(job_key,kind,subscription_id)
 SELECT 'discover:'||b.subscription_id,'discover',b.subscription_id FROM waitly_paddle_bindings b ORDER BY b.confirmed_at LIMIT 20 ON CONFLICT DO NOTHING;
 INSERT INTO waitly_paddle_watch(job_key,kind,subscription_id,transaction_id)
 SELECT 'inspect:'||i.transaction_id,'inspect',i.subscription_id,i.transaction_id FROM waitly_paddle_imports i
 WHERE NOT EXISTS(SELECT 1 FROM waitly_paddle_watch w WHERE w.transaction_id=i.transaction_id) ORDER BY i.recorded_at LIMIT 20 ON CONFLICT DO NOTHING;
 SELECT * INTO j FROM waitly_paddle_watch w WHERE w.next_at<=now() AND (w.lease_until IS NULL OR w.lease_until<=now())
 AND NOT(w.kind='bind' AND w.last_status IN ('bound','cancelled')) ORDER BY w.next_at,w.job_key LIMIT 1 FOR UPDATE SKIP LOCKED;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','empty'); END IF;
 INSERT INTO waitly_paddle_watch_days(run_date,claims) VALUES(d,1) ON CONFLICT(run_date) DO UPDATE SET claims=waitly_paddle_watch_days.claims+1 WHERE waitly_paddle_watch_days.claims<24 RETURNING claims INTO n;
 IF n IS NULL THEN RETURN jsonb_build_object('status','limit'); END IF;
 DELETE FROM waitly_paddle_watch_days WHERE run_date<d-90;
 UPDATE waitly_paddle_watch SET lease=p_lease,lease_until=now()+interval '2 minutes',next_at=now()+interval '1 day' WHERE job_key=j.job_key;
 RETURN jsonb_build_object('status','claimed','key',j.job_key,'kind',j.kind,'attemptId',j.attempt_id,'subscriptionId',j.subscription_id,'transactionId',j.transaction_id);
END; $$;
-- Independent settlement approval is a privileged, immutable attestation
-- against a previously checked provider evidence digest, not a browser claim.
CREATE OR REPLACE FUNCTION public.waitly_paddle_approve_settlement(p_txn text,p_evidence text,p_digest text,p_net integer,p_other integer) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE j waitly_paddle_watch%ROWTYPE; a waitly_paddle_settlement_approvals%ROWTYPE;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM waitly_live_checkout_settings WHERE singleton AND watch_enabled FOR SHARE) OR NOT EXISTS(SELECT 1 FROM waitly_paddle_reconcile_settings WHERE singleton AND enabled FOR SHARE) THEN RETURN 'disabled'; END IF;
 SELECT * INTO j FROM waitly_paddle_watch WHERE transaction_id=p_txn FOR UPDATE;
 IF NOT FOUND OR j.kind<>'inspect' OR j.last_status<>'awaiting_settlement' OR j.evidence IS DISTINCT FROM p_evidence OR j.last_checked<now()-interval '2 days' OR j.lease IS NOT NULL OR p_digest IS NULL OR p_digest!~'^[a-f0-9]{64}$' OR p_net IS NULL OR p_net NOT BETWEEN 0 AND j.provider_net_minor OR p_other IS NULL OR p_other NOT BETWEEN 0 AND j.gross_minor THEN RETURN 'invalid'; END IF;
 SELECT * INTO a FROM waitly_paddle_settlement_approvals WHERE transaction_id=p_txn;
 IF FOUND THEN RETURN CASE WHEN a.evidence=p_evidence AND a.settlement_digest=p_digest AND a.net_minor=p_net AND a.other_minor=p_other THEN 'duplicate' ELSE 'conflict' END; END IF;
 IF EXISTS(SELECT 1 FROM waitly_paddle_settlement_approvals WHERE settlement_digest=p_digest) OR EXISTS(SELECT 1 FROM waitly_paddle_imports WHERE settlement_evidence=p_digest) THEN RETURN 'conflict'; END IF;
 INSERT INTO waitly_paddle_settlement_approvals(transaction_id,evidence,settlement_digest,net_minor,other_minor) VALUES(p_txn,p_evidence,p_digest,p_net,p_other);
 UPDATE waitly_paddle_watch SET next_at=now() WHERE job_key=j.job_key;
 RETURN 'approved';
EXCEPTION WHEN unique_violation THEN RETURN 'conflict';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_paddle_watch_finish(p_key text,p_lease uuid,p_result jsonb) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE j waitly_paddle_watch%ROWTYPE; b waitly_paddle_bindings%ROWTYPE; a waitly_live_checkout_attempts%ROWTYPE; ap waitly_paddle_settlement_approvals%ROWTYPE; status_now text:='review_required'; k text:=p_result->>'kind'; txn text; r text; e text; g integer; net integer; st timestamptz; en timestamptz;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM waitly_live_checkout_settings WHERE singleton AND watch_enabled FOR SHARE) THEN RETURN 'disabled'; END IF;
 SELECT * INTO j FROM waitly_paddle_watch WHERE job_key=p_key AND lease=p_lease AND lease_until>now() FOR UPDATE;
 IF NOT FOUND THEN RETURN 'stale'; END IF;
 IF k='failed' THEN status_now:='failed';
 ELSIF j.kind='bind' THEN
  SELECT * INTO a FROM waitly_live_checkout_attempts WHERE id=j.attempt_id FOR UPDATE;
  IF a.status='bound' THEN status_now:='bound';
  ELSIF a.status='cancelled' THEN status_now:='cancelled';
  ELSIF a.status='ready' AND k='cancelled' THEN UPDATE waitly_live_checkout_attempts SET status='cancelled',updated_at=now() WHERE id=a.id;status_now:='cancelled';
  ELSIF a.status='ready' AND k='bind' THEN
   r:=waitly_live_checkout_bind(a.owner_uid,a.id,a.transaction_id,p_result->>'subscriptionId',p_result->>'customerId',p_result->>'evidence');
   status_now:=CASE WHEN r='bound' THEN 'bound' ELSE 'review_required' END;
  ELSIF a.status='ready' AND k='pending' THEN status_now:='pending';
  END IF;
 ELSIF j.kind='discover' AND k='discover' THEN
  IF jsonb_typeof(p_result->'ids') IS DISTINCT FROM 'array' OR jsonb_array_length(p_result->'ids')>30 THEN RAISE EXCEPTION 'Invalid discovery'; END IF;
  status_now:=CASE WHEN p_result->>'complete'='true' THEN 'discovered' ELSE 'review_required' END;
  FOR txn IN SELECT jsonb_array_elements_text(p_result->'ids') LOOP
   IF txn IS NULL OR txn!~'^txn_[a-z0-9]{26}$' THEN RAISE EXCEPTION 'Invalid transaction'; END IF;
   IF EXISTS(SELECT 1 FROM waitly_paddle_watch WHERE transaction_id=txn AND subscription_id<>j.subscription_id) THEN status_now:='review_required';CONTINUE; END IF;
   IF (SELECT count(*) FROM waitly_paddle_watch WHERE subscription_id=j.subscription_id AND kind='inspect')>=120 AND NOT EXISTS(SELECT 1 FROM waitly_paddle_watch WHERE transaction_id=txn) THEN status_now:='review_required';CONTINUE; END IF;
   INSERT INTO waitly_paddle_watch(job_key,kind,subscription_id,transaction_id) VALUES('inspect:'||txn,'inspect',j.subscription_id,txn) ON CONFLICT DO NOTHING;
  END LOOP;
 ELSIF j.kind='inspect' THEN
  SELECT * INTO b FROM waitly_paddle_bindings WHERE subscription_id=j.subscription_id FOR SHARE;
  IF k='payment' THEN
   e:=p_result->>'evidence';g:=(p_result->>'grossMinor')::integer;net:=(p_result->>'providerNetMinor')::integer;st:=(p_result->>'start')::timestamptz;en:=(p_result->>'end')::timestamptz;
   IF e IS NULL OR e!~'^[a-f0-9]{64}$' OR g IS NULL OR g<>(CASE WHEN b.plan='pro' THEN 900 ELSE 2900 END) OR net IS NULL OR net NOT BETWEEN 0 AND g OR st IS NULL OR en IS NULL OR NOT isfinite(st) OR NOT isfinite(en) OR en IS DISTINCT FROM (((st AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC') THEN RAISE EXCEPTION 'Invalid payment evidence'; END IF;
   SELECT * INTO ap FROM waitly_paddle_settlement_approvals WHERE transaction_id=j.transaction_id;
   IF NOT FOUND THEN
    status_now:=CASE WHEN EXISTS(SELECT 1 FROM waitly_paddle_imports WHERE transaction_id=j.transaction_id AND provider_evidence=e) THEN 'imported' ELSE 'awaiting_settlement' END;
   ELSIF ap.evidence=e THEN
    r:=waitly_paddle_import(b.subscription_id,j.transaction_id,b.customer_id,b.price_id,g,net,ap.net_minor,ap.other_minor,st,en,ap.settlement_digest,e);
    status_now:=CASE WHEN r IN ('activated','queued','duplicate') THEN 'imported' WHEN r='disabled' THEN 'awaiting_settlement' WHEN r='reversed' THEN 'reversed' ELSE 'review_required' END;
   END IF;
  ELSIF k='reverse' THEN
   r:=waitly_paddle_reverse(b.subscription_id,j.transaction_id,b.customer_id,p_result->>'adjustmentId',p_result->>'reason',p_result->>'evidence');
   IF r IN ('reversed','blocked_before_import','duplicate') THEN status_now:='reversed'; END IF;
  ELSIF k='stop' THEN
   r:=waitly_paddle_stop(b.subscription_id,j.transaction_id,b.customer_id);
   IF r IN ('renewal_stopped','duplicate','already_reversed') THEN status_now:='renewal_stopped'; END IF;
  ELSIF k='pending' THEN status_now:='pending';
  END IF;
 END IF;
 UPDATE waitly_paddle_watch SET lease=NULL,lease_until=NULL,last_checked=now(),last_status=status_now,
 evidence=e,gross_minor=g,provider_net_minor=net,starts_at=st,ends_at=en,next_at=now()+interval '1 day' WHERE job_key=j.job_key;
 RETURN status_now;
END; $$;
REVOKE ALL ON TABLE public.waitly_live_checkout_settings,public.waitly_live_checkout_attempts,public.waitly_paddle_watch,public.waitly_paddle_settlement_approvals,public.waitly_paddle_watch_days FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waitly_live_checkout_allowed(),public.waitly_live_checkout_start(text,uuid,text,text,text),public.waitly_live_checkout_attach(text,uuid,text),public.waitly_live_checkout_uncertain(text,uuid),public.waitly_live_checkout_bind(text,uuid,text,text,text,text),public.waitly_paddle_watch_claim(uuid),public.waitly_paddle_approve_settlement(text,text,text,integer,integer),public.waitly_paddle_watch_finish(text,uuid,jsonb) FROM PUBLIC;
COMMIT;
