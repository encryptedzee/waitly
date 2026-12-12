BEGIN;
-- A second application-side spending ceiling. Default is zero and closed.
-- The provider project budget is independently required before activation.
CREATE TABLE IF NOT EXISTS public.waitly_ai_release_settings(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false,
 daily_cap_micros bigint NOT NULL DEFAULT 0 CHECK(daily_cap_micros BETWEEN 0 AND 1000000000),
 CHECK(NOT enabled OR daily_cap_micros>0)
);
INSERT INTO public.waitly_ai_release_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE INDEX IF NOT EXISTS waitly_ai_attempt_created ON public.waitly_ai_attempts(created_at);
CREATE OR REPLACE FUNCTION public.waitly_begin_ai_attempt(p_uid text,p_op uuid,p_estimate bigint) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE result text; cfg waitly_ai_release_settings%ROWTYPE; committed numeric; today timestamptz:=(date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC');
BEGIN
 IF p_uid IS NULL OR p_op IS NULL OR p_estimate IS DISTINCT FROM 100000::bigint THEN RETURN 'invalid'; END IF;
 SELECT * INTO cfg FROM waitly_ai_release_settings WHERE singleton FOR SHARE;
 IF NOT FOUND OR NOT cfg.enabled OR cfg.daily_cap_micros<=0 THEN RETURN 'disabled'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-ai-global',0));
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-ai-attempt:'||p_uid,0));
 IF EXISTS(SELECT 1 FROM waitly_ai_attempts WHERE owner_uid=p_uid AND state<>'settled') THEN RETURN 'pending'; END IF;
 -- An unresolved provider outcome retains its reservation across UTC days.
 -- An actual overrun blocks all further inference until reviewed.
 IF EXISTS(SELECT 1 FROM waitly_ai_attempts WHERE state='overrun') THEN RETURN 'review_required'; END IF;
 SELECT COALESCE(sum(COALESCE(r.actual_micros,r.estimated_micros)),0) INTO committed
 FROM waitly_ai_attempts a JOIN waitly_spend_reservations r USING(owner_uid,operation_id)
 WHERE a.created_at>=today OR a.state<>'settled';
 IF committed+p_estimate>cfg.daily_cap_micros THEN RETURN 'global_limit'; END IF;
 result:=waitly_reserve_spend(p_uid,p_op,p_estimate);
 IF result<>'reserved' THEN RETURN result; END IF;
 INSERT INTO waitly_ai_attempts(owner_uid,operation_id) VALUES(p_uid,p_op);
 RETURN 'reserved';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_finish_ai_attempt(p_uid text,p_op uuid,p_gen text,p_actual bigint) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE a waitly_ai_attempts%ROWTYPE; result text;
BEGIN
 IF p_uid IS NULL OR p_gen IS NULL OR p_actual IS NULL OR p_actual NOT BETWEEN 0 AND 1000000000000 THEN RETURN 'invalid'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-ai-global',0));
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

-- Read-only customer allowance: no generation IDs, other accounts, provider
-- secrets, billing references or project-wide consumption are exposed.
CREATE OR REPLACE FUNCTION public.waitly_ai_usage(p_uid text) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=public,pg_temp AS $$
DECLARE b waitly_spend_budgets%ROWTYPE; pending text; a waitly_ai_release_settings%ROWTYPE; eligible boolean:=false;
BEGIN
 SELECT * INTO a FROM waitly_ai_release_settings WHERE singleton;
 SELECT state INTO pending FROM waitly_ai_attempts WHERE owner_uid=p_uid AND state<>'settled' ORDER BY created_at LIMIT 1;
 SELECT z.* INTO b FROM waitly_spend_budgets z JOIN waitly_account_subscriptions s ON s.owner_uid=z.owner_uid AND s.billing_reference=z.billing_reference AND s.valid_from=z.period_start AND s.expires_at=z.period_end
 WHERE z.owner_uid=p_uid AND s.status='active' AND s.plan IN ('pro','business') AND s.valid_from<=now() AND s.expires_at>now() AND s.verified_at<=now();
 eligible:=FOUND;
 RETURN jsonb_build_object('enabled',COALESCE(a.enabled AND a.daily_cap_micros>0,false),'pending',pending,
 'allowance',CASE WHEN eligible THEN jsonb_build_object('capMicros',b.cap_micros,'reservedMicros',b.reserved_micros,'chargedMicros',b.charged_micros,'remainingMicros',GREATEST(0,b.cap_micros-b.reserved_micros-b.charged_micros),'endsAt',b.period_end) ELSE NULL END);
END; $$;
REVOKE ALL ON TABLE public.waitly_ai_release_settings FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waitly_begin_ai_attempt(text,uuid,bigint),public.waitly_finish_ai_attempt(text,uuid,text,bigint),public.waitly_ai_usage(text) FROM PUBLIC;
COMMIT;
