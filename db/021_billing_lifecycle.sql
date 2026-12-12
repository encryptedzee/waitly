BEGIN;
-- Verified-receipt ledger. No payment initiation or public payment webhook.
-- A separately authorized billing operator/adapter must verify receipts,
-- customer binding, net settlement and provider events outside this schema.
CREATE TABLE IF NOT EXISTS public.waitly_billing_settings(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 receipt_import_enabled boolean NOT NULL DEFAULT false
);
INSERT INTO public.waitly_billing_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.waitly_billing_periods(
 reference text PRIMARY KEY CHECK(reference~'^[A-Za-z0-9_.:-]{1,160}$'),
 owner_uid text NOT NULL CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 plan text NOT NULL CHECK(plan IN ('pro','business')),
 currency text NOT NULL DEFAULT 'USD' CHECK(currency='USD'),
 gross_minor integer NOT NULL CHECK((plan='pro' AND gross_minor=900) OR (plan='business' AND gross_minor=2900)),
 net_minor integer NOT NULL CHECK(net_minor BETWEEN 0 AND gross_minor),
 other_cost_minor integer NOT NULL CHECK(other_cost_minor BETWEEN 0 AND gross_minor),
 budget_micros bigint NOT NULL CHECK(budget_micros=GREATEST(0,LEAST(net_minor/5,net_minor*3/10-other_cost_minor))::bigint*10000),
 starts_at timestamptz NOT NULL,
 ends_at timestamptz NOT NULL,
 verified_at timestamptz NOT NULL DEFAULT now(),
 evidence_ref text NOT NULL CHECK(evidence_ref~'^[A-Za-z0-9_.:-]{1,160}$'),
 status text NOT NULL DEFAULT 'paid' CHECK(status IN ('paid','reversed')),
 renewal_stopped_at timestamptz,
 reversal_at timestamptz,
 reversal_reason text CHECK(reversal_reason IN ('refund','chargeback')),
 CHECK(ends_at=((starts_at AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC'),
 CHECK((status='reversed')=(reversal_at IS NOT NULL AND reversal_reason IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS waitly_billing_period_owner ON public.waitly_billing_periods(owner_uid,starts_at DESC);
CREATE INDEX IF NOT EXISTS waitly_billing_period_due ON public.waitly_billing_periods(starts_at,ends_at) WHERE status='paid';
CREATE TABLE IF NOT EXISTS public.waitly_billing_events(
 event_ref text PRIMARY KEY CHECK(event_ref~'^[A-Za-z0-9_.:-]{1,160}$'),
 payment_ref text NOT NULL REFERENCES public.waitly_billing_periods(reference),
 kind text NOT NULL CHECK(kind IN ('renewal_stopped','refund','chargeback')),
 recorded_at timestamptz NOT NULL DEFAULT now()
);
-- The old single subscription row is a projection of the current verified
-- period. Never overwrite a legacy/unmanaged subscription. No new budget
-- is created by synchronization.
CREATE OR REPLACE FUNCTION public.waitly_sync_billing(p_uid text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE p waitly_billing_periods%ROWTYPE; s waitly_account_subscriptions%ROWTYPE; enabled_now boolean;
BEGIN
 IF p_uid IS NULL OR p_uid NOT LIKE 'neon:%' OR char_length(p_uid) NOT BETWEEN 6 AND 125 THEN RETURN 'invalid'; END IF;
 SELECT receipt_import_enabled INTO enabled_now FROM waitly_billing_settings WHERE singleton FOR SHARE;
 IF enabled_now IS DISTINCT FROM true THEN RETURN 'disabled'; END IF;
 SELECT paid_entitlements_enabled INTO enabled_now FROM waitly_commercial_settings WHERE singleton FOR SHARE;
 IF enabled_now IS DISTINCT FROM true THEN RETURN 'disabled'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-billing-owner:'||p_uid,0));
 SELECT * INTO s FROM waitly_account_subscriptions WHERE owner_uid=p_uid FOR UPDATE;
 IF FOUND AND NOT EXISTS(SELECT 1 FROM waitly_billing_periods b WHERE b.owner_uid=p_uid AND 'billing:'||b.reference=s.billing_reference) THEN RETURN 'unmanaged'; END IF;
 SELECT * INTO p FROM waitly_billing_periods b WHERE b.owner_uid=p_uid AND b.status='paid' AND b.starts_at<=now() AND b.ends_at>now() ORDER BY starts_at DESC LIMIT 1;
 IF NOT FOUND THEN RETURN 'no_current'; END IF;
 IF s.billing_reference='billing:'||p.reference THEN
  -- A separately revoked/suspended projection is not silently reinstated.
  RETURN CASE WHEN s.status='active' THEN 'current' ELSE 'suspended' END;
 END IF;
 IF s.owner_uid IS NOT NULL AND s.status='active' AND s.expires_at>now() THEN RETURN 'conflict'; END IF;
 INSERT INTO waitly_account_subscriptions(owner_uid,plan,status,valid_from,expires_at,verified_at,billing_reference)
 VALUES(p_uid,p.plan,'active',p.starts_at,p.ends_at,p.verified_at,'billing:'||p.reference)
 ON CONFLICT(owner_uid) DO UPDATE SET plan=EXCLUDED.plan,status=EXCLUDED.status,valid_from=EXCLUDED.valid_from,expires_at=EXCLUDED.expires_at,verified_at=EXCLUDED.verified_at,billing_reference=EXCLUDED.billing_reference,updated_at=now();
 RETURN 'activated';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_record_billing_period(p_uid text,p_reference text,p_plan text,p_gross integer,p_net integer,p_other integer,p_start timestamptz,p_end timestamptz,p_evidence text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE p waitly_billing_periods%ROWTYPE; enabled_now boolean; budget bigint; inserted text;
BEGIN
 IF p_uid IS NULL OR p_uid NOT LIKE 'neon:%' OR char_length(p_uid) NOT BETWEEN 6 AND 125
 OR p_reference IS NULL OR p_reference!~'^[A-Za-z0-9_.:-]{1,160}$' OR p_evidence IS NULL OR p_evidence!~'^[A-Za-z0-9_.:-]{1,160}$'
 OR p_plan IS NULL OR p_plan NOT IN ('pro','business') OR p_gross IS NULL OR p_gross<>(CASE WHEN p_plan='pro' THEN 900 ELSE 2900 END)
 OR p_net IS NULL OR p_net NOT BETWEEN 0 AND p_gross OR p_other IS NULL OR p_other NOT BETWEEN 0 AND p_gross
 OR p_start IS NULL OR p_end IS NULL OR NOT isfinite(p_start) OR NOT isfinite(p_end)
 OR p_end IS DISTINCT FROM (((p_start AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC') THEN RETURN 'invalid'; END IF;
 SELECT receipt_import_enabled INTO enabled_now FROM waitly_billing_settings WHERE singleton FOR SHARE;
 IF enabled_now IS DISTINCT FROM true THEN RETURN 'disabled'; END IF;
 SELECT paid_entitlements_enabled INTO enabled_now FROM waitly_commercial_settings WHERE singleton FOR SHARE;
 IF enabled_now IS DISTINCT FROM true THEN RETURN 'disabled'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-billing-owner:'||p_uid,0));
 SELECT * INTO p FROM waitly_billing_periods WHERE reference=p_reference;
 IF FOUND THEN RETURN CASE WHEN p.owner_uid=p_uid AND p.plan=p_plan AND p.gross_minor=p_gross AND p.net_minor=p_net AND p.other_cost_minor=p_other AND p.starts_at=p_start AND p.ends_at=p_end AND p.evidence_ref=p_evidence THEN 'duplicate' ELSE 'conflict' END; END IF;
 -- Never grant expired periods or accept far-future advances; manual review
 -- handles disputes, prorating, discounts, non-USD and overlapping periods.
 IF p_end<=now() OR p_start>now()+interval '32 days' OR p_start<now()-interval '32 days' THEN RETURN 'invalid'; END IF;
 IF EXISTS(SELECT 1 FROM waitly_account_subscriptions s WHERE s.owner_uid=p_uid AND NOT EXISTS(SELECT 1 FROM waitly_billing_periods b WHERE b.owner_uid=p_uid AND 'billing:'||b.reference=s.billing_reference)) THEN RETURN 'unmanaged'; END IF;
 IF EXISTS(SELECT 1 FROM waitly_billing_periods b WHERE b.owner_uid=p_uid AND b.starts_at<p_end AND b.ends_at>p_start) THEN RETURN 'overlap'; END IF;
 IF (SELECT count(*) FROM waitly_billing_periods b WHERE b.owner_uid=p_uid AND b.ends_at>now())>=2 THEN RETURN 'limit'; END IF;
 budget:=GREATEST(0,LEAST(p_net/5,p_net*3/10-p_other))::bigint*10000;
 INSERT INTO waitly_billing_periods(reference,owner_uid,plan,gross_minor,net_minor,other_cost_minor,budget_micros,starts_at,ends_at,evidence_ref)
 VALUES(p_reference,p_uid,p_plan,p_gross,p_net,p_other,budget,p_start,p_end,p_evidence)
 ON CONFLICT(reference) DO NOTHING RETURNING reference INTO inserted;
 IF inserted IS NULL THEN RETURN 'conflict'; END IF;
 INSERT INTO waitly_spend_budgets(owner_uid,billing_reference,period_start,period_end,cap_micros)
 VALUES(p_uid,'billing:'||p_reference,p_start,p_end,budget);
 IF p_start<=now() THEN
  IF waitly_sync_billing(p_uid) NOT IN ('activated','current') THEN RAISE EXCEPTION 'Billing projection conflict'; END IF;
  RETURN 'activated';
 END IF;
 RETURN 'queued';
END; $$;
-- Record external provider-confirmed events only. Does not send refunds,
-- cancel mandates or charge cards. Reversal affects the funded period, not
-- unrelated later payments, and preserves already incurred provider costs.
CREATE OR REPLACE FUNCTION public.waitly_record_billing_event(p_reference text,p_event text,p_kind text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE p waitly_billing_periods%ROWTYPE; e waitly_billing_events%ROWTYPE; enabled_now boolean; inserted text;
BEGIN
 IF p_reference IS NULL OR p_reference!~'^[A-Za-z0-9_.:-]{1,160}$' OR p_event IS NULL OR p_event!~'^[A-Za-z0-9_.:-]{1,160}$' OR p_kind IS NULL OR p_kind NOT IN ('renewal_stopped','refund','chargeback') THEN RETURN 'invalid'; END IF;
 -- Reversals are allowed even when new receipt import is disabled.
 SELECT * INTO p FROM waitly_billing_periods WHERE reference=p_reference;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-billing-owner:'||p.owner_uid,0));
 SELECT * INTO p FROM waitly_billing_periods WHERE reference=p_reference FOR UPDATE;
 SELECT * INTO e FROM waitly_billing_events WHERE event_ref=p_event;
 IF FOUND THEN RETURN CASE WHEN e.payment_ref=p_reference AND e.kind=p_kind THEN 'duplicate' ELSE 'conflict' END; END IF;
 IF p.status='reversed' THEN RETURN 'already_reversed'; END IF;
 INSERT INTO waitly_billing_events(event_ref,payment_ref,kind) VALUES(p_event,p_reference,p_kind) ON CONFLICT(event_ref) DO NOTHING RETURNING event_ref INTO inserted;
 IF inserted IS NULL THEN RETURN 'conflict'; END IF;
 IF p_kind='renewal_stopped' THEN
  UPDATE waitly_billing_periods SET renewal_stopped_at=COALESCE(renewal_stopped_at,now()) WHERE reference=p_reference;
  RETURN 'renewal_stopped';
 END IF;
 UPDATE waitly_billing_periods SET status='reversed',reversal_at=now(),reversal_reason=p_kind WHERE reference=p_reference;
 UPDATE waitly_account_subscriptions SET status='revoked',updated_at=now() WHERE owner_uid=p.owner_uid AND billing_reference='billing:'||p_reference;
 RETURN 'reversed';
END; $$;
-- Read-only, owner-filtered customer receipt projection. No internal
-- provider evidence references, net margins, secrets or other accounts.
CREATE OR REPLACE FUNCTION public.waitly_billing_history(p_uid text) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT COALESCE(jsonb_agg(jsonb_build_object('plan',plan,'amountMinor',gross_minor,'currency',currency,'startsAt',starts_at,'endsAt',ends_at,
 'status',CASE WHEN status='reversed' THEN 'reversed' WHEN starts_at>now() THEN 'queued' WHEN ends_at<=now() THEN 'expired' ELSE 'paid' END,
 'renewalStopped',renewal_stopped_at IS NOT NULL) ORDER BY starts_at DESC),'[]'::jsonb)
 FROM (SELECT * FROM waitly_billing_periods WHERE owner_uid=p_uid ORDER BY starts_at DESC LIMIT 24) b;
$$;
REVOKE ALL ON TABLE public.waitly_billing_settings,public.waitly_billing_periods,public.waitly_billing_events FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waitly_sync_billing(text),public.waitly_record_billing_period(text,text,text,integer,integer,integer,timestamptz,timestamptz,text),public.waitly_record_billing_event(text,text,text),public.waitly_billing_history(text) FROM PUBLIC;
COMMIT;
