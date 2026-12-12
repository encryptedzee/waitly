BEGIN;
-- Privileged operator-only live reconciliation; no browser/API write path.
CREATE TABLE IF NOT EXISTS public.waitly_paddle_reconcile_settings(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO public.waitly_paddle_reconcile_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.waitly_paddle_bindings(
 subscription_id text PRIMARY KEY CHECK(subscription_id~'^sub_[a-z0-9]{26}$'),
 owner_uid text NOT NULL UNIQUE CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 customer_id text NOT NULL UNIQUE CHECK(customer_id~'^ctm_[a-z0-9]{26}$'),
 initial_transaction_id text NOT NULL UNIQUE CHECK(initial_transaction_id~'^txn_[a-z0-9]{26}$'),
 plan text NOT NULL CHECK(plan IN ('pro','business')),price_id text NOT NULL CHECK(price_id~'^pri_[a-z0-9]{26}$'),
 checkout_evidence text NOT NULL UNIQUE CHECK(checkout_evidence~'^[a-f0-9]{64}$'),
 confirmed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.waitly_paddle_imports(
 transaction_id text PRIMARY KEY CHECK(transaction_id~'^txn_[a-z0-9]{26}$'),
 subscription_id text NOT NULL REFERENCES public.waitly_paddle_bindings(subscription_id),
 billing_reference text NOT NULL UNIQUE REFERENCES public.waitly_billing_periods(reference),
 provider_net_minor integer NOT NULL CHECK(provider_net_minor BETWEEN 0 AND 2900),
 settlement_evidence text NOT NULL UNIQUE CHECK(settlement_evidence~'^[a-f0-9]{64}$'),
 provider_evidence text NOT NULL CHECK(provider_evidence~'^[a-f0-9]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 CHECK(billing_reference='paddle:'||transaction_id)
);
CREATE INDEX IF NOT EXISTS waitly_paddle_import_sub ON public.waitly_paddle_imports(subscription_id);
CREATE TABLE IF NOT EXISTS public.waitly_paddle_reversals(
 transaction_id text PRIMARY KEY CHECK(transaction_id~'^txn_[a-z0-9]{26}$'),
 subscription_id text NOT NULL REFERENCES public.waitly_paddle_bindings(subscription_id),
 adjustment_id text NOT NULL UNIQUE CHECK(adjustment_id~'^adj_[a-z0-9]{26}$'),
 reason text NOT NULL CHECK(reason IN ('refund','chargeback')),
 provider_evidence text NOT NULL CHECK(provider_evidence~'^[a-f0-9]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION public.waitly_paddle_bind(p_uid text,p_sub text,p_customer text,p_txn text,p_plan text,p_price text,p_evidence text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE b waitly_paddle_bindings%ROWTYPE; enabled_now boolean;
BEGIN
 IF p_uid IS NULL OR p_uid NOT LIKE 'neon:%' OR char_length(p_uid) NOT BETWEEN 6 AND 125 OR p_sub IS NULL OR p_sub!~'^sub_[a-z0-9]{26}$' OR p_customer IS NULL OR p_customer!~'^ctm_[a-z0-9]{26}$' OR p_txn IS NULL OR p_txn!~'^txn_[a-z0-9]{26}$' OR p_plan IS NULL OR p_plan NOT IN ('pro','business') OR p_price IS NULL OR p_price!~'^pri_[a-z0-9]{26}$' OR p_evidence IS NULL OR p_evidence!~'^[a-f0-9]{64}$' THEN RETURN 'invalid'; END IF;
 SELECT enabled INTO enabled_now FROM waitly_paddle_reconcile_settings WHERE singleton FOR SHARE;
 IF enabled_now IS DISTINCT FROM true THEN RETURN 'disabled'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-paddle-reconcile',0));
 IF EXISTS(SELECT 1 FROM waitly_payment_test_attempts WHERE transaction_id=p_txn OR subscription_id=p_sub OR price_id=p_price) THEN RETURN 'sandbox'; END IF;
 SELECT * INTO b FROM waitly_paddle_bindings WHERE subscription_id=p_sub;
 IF FOUND THEN RETURN CASE WHEN b.owner_uid=p_uid AND b.customer_id=p_customer AND b.initial_transaction_id=p_txn AND b.plan=p_plan AND b.price_id=p_price AND b.checkout_evidence=p_evidence THEN 'duplicate' ELSE 'conflict' END; END IF;
 IF EXISTS(SELECT 1 FROM waitly_paddle_bindings WHERE owner_uid=p_uid OR customer_id=p_customer OR initial_transaction_id=p_txn OR checkout_evidence=p_evidence) THEN RETURN 'conflict'; END IF;
 INSERT INTO waitly_paddle_bindings(subscription_id,owner_uid,customer_id,initial_transaction_id,plan,price_id,checkout_evidence) VALUES(p_sub,p_uid,p_customer,p_txn,p_plan,p_price,p_evidence);
 RETURN 'bound';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_paddle_import(p_sub text,p_txn text,p_customer text,p_price text,p_gross integer,p_provider_net integer,p_settled_net integer,p_other integer,p_start timestamptz,p_end timestamptz,p_settlement text,p_evidence text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE b waitly_paddle_bindings%ROWTYPE; i waitly_paddle_imports%ROWTYPE; p waitly_billing_periods%ROWTYPE; result text; enabled_now boolean; ref text;
BEGIN
 IF p_txn IS NULL OR p_txn!~'^txn_[a-z0-9]{26}$' OR p_gross IS NULL OR p_provider_net IS NULL OR p_settled_net IS NULL OR p_other IS NULL OR p_provider_net NOT BETWEEN 0 AND p_gross OR p_settled_net NOT BETWEEN 0 AND p_provider_net OR p_other NOT BETWEEN 0 AND p_gross OR p_settlement IS NULL OR p_settlement!~'^[a-f0-9]{64}$' OR p_evidence IS NULL OR p_evidence!~'^[a-f0-9]{64}$' OR p_start IS NULL OR p_end IS NULL THEN RETURN 'invalid'; END IF;
 SELECT enabled INTO enabled_now FROM waitly_paddle_reconcile_settings WHERE singleton FOR SHARE;
 IF enabled_now IS DISTINCT FROM true THEN RETURN 'disabled'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-paddle-reconcile',0));
 SELECT * INTO b FROM waitly_paddle_bindings WHERE subscription_id=p_sub FOR SHARE;
 IF NOT FOUND OR b.customer_id IS DISTINCT FROM p_customer OR b.price_id IS DISTINCT FROM p_price OR p_gross<>(CASE WHEN b.plan='pro' THEN 900 ELSE 2900 END) THEN RETURN 'unbound'; END IF;
 IF EXISTS(SELECT 1 FROM waitly_payment_test_attempts WHERE transaction_id=p_txn OR subscription_id=p_sub OR price_id=p_price) THEN RETURN 'sandbox'; END IF;
 IF EXISTS(SELECT 1 FROM waitly_paddle_reversals WHERE transaction_id=p_txn) THEN RETURN 'reversed'; END IF;
 ref:='paddle:'||p_txn;
 SELECT * INTO i FROM waitly_paddle_imports WHERE transaction_id=p_txn;
 IF FOUND THEN
  SELECT * INTO p FROM waitly_billing_periods WHERE reference=i.billing_reference;
  RETURN CASE WHEN i.subscription_id=p_sub AND i.provider_net_minor=p_provider_net AND i.settlement_evidence=p_settlement AND i.provider_evidence=p_evidence AND p.owner_uid=b.owner_uid AND p.net_minor=p_settled_net AND p.other_cost_minor=p_other AND p.starts_at=p_start AND p.ends_at=p_end THEN 'duplicate' ELSE 'conflict' END;
 END IF;
 IF EXISTS(SELECT 1 FROM waitly_paddle_imports WHERE settlement_evidence=p_settlement) OR EXISTS(SELECT 1 FROM waitly_billing_periods WHERE reference=ref) OR EXISTS(SELECT 1 FROM waitly_paddle_bindings WHERE initial_transaction_id=p_txn AND subscription_id<>p_sub) THEN RETURN 'conflict'; END IF;
 IF p_txn<>b.initial_transaction_id AND NOT EXISTS(SELECT 1 FROM waitly_paddle_imports WHERE subscription_id=p_sub) THEN RETURN 'initial_required'; END IF;
 result:=waitly_record_billing_period(b.owner_uid,ref,b.plan,p_gross,p_settled_net,p_other,p_start,p_end,'paddle-proof:'||p_evidence);
 IF result NOT IN ('activated','queued') THEN RETURN result; END IF;
 INSERT INTO waitly_paddle_imports(transaction_id,subscription_id,billing_reference,provider_net_minor,settlement_evidence,provider_evidence) VALUES(p_txn,p_sub,ref,p_provider_net,p_settlement,p_evidence);
 RETURN result;
END; $$;
-- Negative events remain recordable after new imports are disabled.
CREATE OR REPLACE FUNCTION public.waitly_paddle_reverse(p_sub text,p_txn text,p_customer text,p_adj text,p_kind text,p_evidence text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE b waitly_paddle_bindings%ROWTYPE; i waitly_paddle_imports%ROWTYPE; a waitly_paddle_reversals%ROWTYPE; result text;
BEGIN
 IF p_txn IS NULL OR p_txn!~'^txn_[a-z0-9]{26}$' OR p_adj IS NULL OR p_adj!~'^adj_[a-z0-9]{26}$' OR p_kind IS NULL OR p_kind NOT IN ('refund','chargeback') OR p_evidence IS NULL OR p_evidence!~'^[a-f0-9]{64}$' THEN RETURN 'invalid'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-paddle-reconcile',0));
 SELECT * INTO b FROM waitly_paddle_bindings WHERE subscription_id=p_sub FOR SHARE;
 IF NOT FOUND OR b.customer_id IS DISTINCT FROM p_customer THEN RETURN 'unbound'; END IF;
 IF EXISTS(SELECT 1 FROM waitly_payment_test_attempts WHERE transaction_id=p_txn OR subscription_id=p_sub) THEN RETURN 'sandbox'; END IF;
 SELECT * INTO a FROM waitly_paddle_reversals WHERE transaction_id=p_txn;
 IF FOUND THEN RETURN CASE WHEN a.subscription_id=p_sub AND a.adjustment_id=p_adj AND a.reason=p_kind AND a.provider_evidence=p_evidence THEN 'duplicate' ELSE 'review_required' END; END IF;
 IF EXISTS(SELECT 1 FROM waitly_paddle_reversals WHERE adjustment_id=p_adj) OR EXISTS(SELECT 1 FROM waitly_paddle_bindings WHERE initial_transaction_id=p_txn AND subscription_id<>p_sub) THEN RETURN 'conflict'; END IF;
 SELECT * INTO i FROM waitly_paddle_imports WHERE transaction_id=p_txn;
 IF FOUND THEN
  IF i.subscription_id<>p_sub THEN RETURN 'conflict'; END IF;
  result:=waitly_record_billing_event(i.billing_reference,'paddle:'||p_adj,p_kind);
  IF result NOT IN ('reversed','already_reversed','duplicate') THEN RETURN result; END IF;
 ELSIF EXISTS(SELECT 1 FROM waitly_billing_periods WHERE reference='paddle:'||p_txn) THEN RETURN 'review_required';
 END IF;
 INSERT INTO waitly_paddle_reversals(transaction_id,subscription_id,adjustment_id,reason,provider_evidence) VALUES(p_txn,p_sub,p_adj,p_kind,p_evidence);
 RETURN CASE WHEN i.transaction_id IS NULL THEN 'blocked_before_import' ELSE 'reversed' END;
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_paddle_stop(p_sub text,p_txn text,p_customer text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE b waitly_paddle_bindings%ROWTYPE; i waitly_paddle_imports%ROWTYPE;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-paddle-reconcile',0));
 SELECT * INTO b FROM waitly_paddle_bindings WHERE subscription_id=p_sub FOR SHARE;
 IF NOT FOUND OR b.customer_id IS DISTINCT FROM p_customer THEN RETURN 'unbound'; END IF;
 SELECT * INTO i FROM waitly_paddle_imports WHERE transaction_id=p_txn AND subscription_id=p_sub;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 RETURN waitly_record_billing_event(i.billing_reference,'paddle:cancel:'||p_txn,'renewal_stopped');
END; $$;
REVOKE ALL ON TABLE public.waitly_paddle_reconcile_settings,public.waitly_paddle_bindings,public.waitly_paddle_imports,public.waitly_paddle_reversals FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waitly_paddle_bind(text,text,text,text,text,text,text),public.waitly_paddle_import(text,text,text,text,integer,integer,integer,integer,timestamptz,timestamptz,text,text),public.waitly_paddle_reverse(text,text,text,text,text,text),public.waitly_paddle_stop(text,text,text) FROM PUBLIC;
COMMIT;
