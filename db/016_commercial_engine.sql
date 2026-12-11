BEGIN;
-- Server-only accounting. All activation flags start closed. No billing writer or
-- provider execution is introduced here. UTC calendar months are provisional.
CREATE TABLE IF NOT EXISTS public.waitly_commercial_settings (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 research_started_at timestamptz,
 paid_entitlements_enabled boolean NOT NULL DEFAULT false,
 paid_spend_enabled boolean NOT NULL DEFAULT false,
 CHECK(NOT paid_spend_enabled OR paid_entitlements_enabled)
);
INSERT INTO public.waitly_commercial_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.waitly_research_usage_monthly(
 owner_uid text NOT NULL CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 period_start date NOT NULL CHECK(EXTRACT(DAY FROM period_start)=1),
 metric text NOT NULL CHECK(metric IN ('surveys','responses')),
 used integer NOT NULL CHECK(used BETWEEN 0 AND 5000),
 PRIMARY KEY(owner_uid,period_start,metric)
);
CREATE OR REPLACE FUNCTION public.waitly_commercial_plan(p_uid text) RETURNS text
LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT COALESCE((SELECT s.plan FROM waitly_account_subscriptions s
 JOIN waitly_commercial_settings c ON c.singleton AND c.paid_entitlements_enabled
 WHERE s.owner_uid=p_uid AND s.status='active' AND s.valid_from<=now()
 AND s.expires_at>now() AND s.verified_at<=now() AND length(trim(s.billing_reference))>0),'free');
$$;
CREATE OR REPLACE FUNCTION public.waitly_research_cap(p_plan text,p_metric text) RETURNS integer
LANGUAGE sql IMMUTABLE SET search_path=public,pg_temp AS $$
 SELECT CASE p_metric WHEN 'surveys' THEN CASE p_plan WHEN 'business' THEN 50 WHEN 'pro' THEN 10 ELSE 2 END
 WHEN 'responses' THEN CASE p_plan WHEN 'business' THEN 5000 WHEN 'pro' THEN 1000 ELSE 100 END ELSE NULL END;
$$;
CREATE OR REPLACE FUNCTION public.waitly_take_research(p_uid text,p_metric text) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE cap integer; month_start date; n integer;
BEGIN
 IF p_uid IS NULL OR p_uid NOT LIKE 'neon:%' OR char_length(p_uid) NOT BETWEEN 6 AND 125
 OR p_metric IS NULL OR p_metric NOT IN ('surveys','responses') THEN RETURN false; END IF;
 cap:=waitly_research_cap(waitly_commercial_plan(p_uid),p_metric);
 month_start:=date_trunc('month',now() AT TIME ZONE 'UTC')::date;
 -- The conflicting row is locked by the upsert; competing collections cannot
 -- both consume the last allowance. Rejections roll back the enclosing write.
 INSERT INTO waitly_research_usage_monthly(owner_uid,period_start,metric,used)
 VALUES(p_uid,month_start,p_metric,1)
 ON CONFLICT(owner_uid,period_start,metric) DO UPDATE SET used=waitly_research_usage_monthly.used+1
 WHERE waitly_research_usage_monthly.used<cap RETURNING used INTO n;
 RETURN n IS NOT NULL;
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_charge_research() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE o waitly_outcomes%ROWTYPE; starts timestamptz; kind text; metric text;
BEGIN
 SELECT research_started_at INTO starts FROM waitly_commercial_settings WHERE singleton FOR SHARE;
 IF starts IS NULL OR starts>now() THEN RETURN NEW; END IF;
 SELECT * INTO o FROM waitly_outcomes WHERE id=NEW.outcome_id;
 IF NOT FOUND OR o.owner_uid IS NULL OR o.created_at<starts THEN RETURN NEW; END IF;
 -- The creation trigger is deferred so a visual page inserted in the same
 -- CTE/transaction can be classified correctly. Legacy untyped surveys count.
 SELECT presentation->>'kind' INTO kind FROM waitly_presentations WHERE outcome_id=o.id;
 IF COALESCE(kind,'survey') IN ('offer','service','job','find_work','community') THEN RETURN NEW; END IF;
 metric:=CASE TG_TABLE_NAME WHEN 'waitly_surveys' THEN 'surveys' ELSE 'responses' END;
 IF NOT waitly_take_research(o.owner_uid,metric) THEN
  IF metric='surveys' THEN RAISE EXCEPTION 'Research creation allowance reached' USING ERRCODE='WQ001';
  ELSE RAISE EXCEPTION 'Research response allowance reached' USING ERRCODE='WQ002'; END IF;
 END IF;
 RETURN NEW;
END; $$;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='waitly_research_created' AND tgrelid='public.waitly_surveys'::regclass) THEN
  CREATE CONSTRAINT TRIGGER waitly_research_created AFTER INSERT ON public.waitly_surveys
   DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.waitly_charge_research();
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='waitly_research_response' AND tgrelid='public.waitly_survey_responses'::regclass) THEN
  CREATE TRIGGER waitly_research_response AFTER INSERT ON public.waitly_survey_responses
   FOR EACH ROW EXECUTE FUNCTION public.waitly_charge_research();
 END IF;
END $$;
CREATE OR REPLACE FUNCTION public.waitly_research_usage(p_uid text) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=public,pg_temp AS $$
DECLARE starts timestamptz; month_start date; plan_name text; created_count integer; response_count integer;
BEGIN
 IF p_uid IS NULL OR p_uid NOT LIKE 'neon:%' OR char_length(p_uid) NOT BETWEEN 6 AND 125 THEN RETURN NULL; END IF;
 SELECT research_started_at INTO starts FROM waitly_commercial_settings WHERE singleton;
 month_start:=date_trunc('month',now() AT TIME ZONE 'UTC')::date;
 plan_name:=waitly_commercial_plan(p_uid);
 SELECT COALESCE(max(used) FILTER(WHERE metric='surveys'),0),COALESCE(max(used) FILTER(WHERE metric='responses'),0)
 INTO created_count,response_count FROM waitly_research_usage_monthly WHERE owner_uid=p_uid AND period_start=month_start;
 RETURN jsonb_build_object('active',COALESCE(starts<=now(),false),'periodStart',month_start,'resetDate',(month_start+interval '1 month')::date,
  'surveysUsed',created_count,'surveysLimit',waitly_research_cap(plan_name,'surveys'),
  'responsesUsed',response_count,'responsesLimit',waitly_research_cap(plan_name,'responses'));
END; $$;
-- Cost accounting uses integer micro-US dollars (one million per USD).
-- A verified billing/operations process must provision each budget, with
-- direct costs and margin already accounted for. The app never creates one.
CREATE TABLE IF NOT EXISTS public.waitly_spend_budgets(
 owner_uid text NOT NULL CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 billing_reference text NOT NULL CHECK(char_length(billing_reference) BETWEEN 1 AND 200),
 period_start timestamptz NOT NULL,
 period_end timestamptz NOT NULL CHECK(period_end>period_start),
 cap_micros bigint NOT NULL CHECK(cap_micros BETWEEN 0 AND 1000000000000),
 reserved_micros bigint NOT NULL DEFAULT 0 CHECK(reserved_micros>=0),
 charged_micros bigint NOT NULL DEFAULT 0 CHECK(charged_micros>=0),
 PRIMARY KEY(owner_uid,billing_reference)
);
CREATE TABLE IF NOT EXISTS public.waitly_spend_reservations(
 owner_uid text NOT NULL,
 operation_id uuid NOT NULL,
 billing_reference text NOT NULL,
 estimated_micros bigint NOT NULL CHECK(estimated_micros BETWEEN 1 AND 1000000000000),
 actual_micros bigint CHECK(actual_micros BETWEEN 0 AND 1000000000000),
 created_at timestamptz NOT NULL DEFAULT now(),
 settled_at timestamptz,
 PRIMARY KEY(owner_uid,operation_id),
 FOREIGN KEY(owner_uid,billing_reference) REFERENCES public.waitly_spend_budgets(owner_uid,billing_reference),
 CHECK((actual_micros IS NULL)=(settled_at IS NULL))
);
CREATE OR REPLACE FUNCTION public.waitly_reserve_spend(p_uid text,p_operation uuid,p_estimate bigint) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE settings waitly_commercial_settings%ROWTYPE; s waitly_account_subscriptions%ROWTYPE;
 b waitly_spend_budgets%ROWTYPE; r waitly_spend_reservations%ROWTYPE;
BEGIN
 IF p_uid IS NULL OR p_operation IS NULL OR p_estimate IS NULL OR p_estimate NOT BETWEEN 1 AND 1000000000000 THEN RETURN 'invalid'; END IF;
 SELECT * INTO settings FROM waitly_commercial_settings WHERE singleton FOR SHARE;
 IF NOT FOUND OR NOT settings.paid_spend_enabled OR NOT settings.paid_entitlements_enabled THEN RETURN 'disabled'; END IF;
 SELECT * INTO s FROM waitly_account_subscriptions WHERE owner_uid=p_uid FOR SHARE;
 IF NOT FOUND OR s.status<>'active' OR s.valid_from>now() OR s.expires_at<=now()
  OR s.verified_at>now() OR length(trim(s.billing_reference))=0 THEN RETURN 'not_entitled'; END IF;
 SELECT * INTO b FROM waitly_spend_budgets WHERE owner_uid=p_uid AND billing_reference=s.billing_reference FOR UPDATE;
 IF NOT FOUND OR b.period_start<>s.valid_from OR b.period_end<>s.expires_at THEN RETURN 'no_budget'; END IF;
 SELECT * INTO r FROM waitly_spend_reservations WHERE owner_uid=p_uid AND operation_id=p_operation;
 IF FOUND THEN RETURN CASE WHEN r.billing_reference=b.billing_reference AND r.estimated_micros=p_estimate
  THEN 'already_recorded' ELSE 'conflict' END; END IF;
 IF b.charged_micros+b.reserved_micros+p_estimate>b.cap_micros THEN RETURN 'limit'; END IF;
 INSERT INTO waitly_spend_reservations(owner_uid,operation_id,billing_reference,estimated_micros)
 VALUES(p_uid,p_operation,b.billing_reference,p_estimate);
 UPDATE waitly_spend_budgets SET reserved_micros=reserved_micros+p_estimate WHERE owner_uid=p_uid AND billing_reference=b.billing_reference;
 -- Only this newly inserted result grants a future worker one execution.
 RETURN 'reserved';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_settle_spend(p_uid text,p_operation uuid,p_actual bigint) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE b waitly_spend_budgets%ROWTYPE; r waitly_spend_reservations%ROWTYPE; ref text;
BEGIN
 IF p_uid IS NULL OR p_operation IS NULL OR p_actual IS NULL OR p_actual NOT BETWEEN 0 AND 1000000000000 THEN RETURN 'invalid'; END IF;
 SELECT billing_reference INTO ref FROM waitly_spend_reservations WHERE owner_uid=p_uid AND operation_id=p_operation;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 -- Same lock ordering as reservation. Settlement remains available after
 -- expiry/revocation to account for actual provider invoices.
 SELECT * INTO b FROM waitly_spend_budgets WHERE owner_uid=p_uid AND billing_reference=ref FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 SELECT * INTO r FROM waitly_spend_reservations WHERE owner_uid=p_uid AND operation_id=p_operation FOR UPDATE;
 IF r.settled_at IS NOT NULL THEN RETURN CASE WHEN r.actual_micros=p_actual THEN 'already_settled' ELSE 'conflict' END; END IF;
 UPDATE waitly_spend_reservations SET actual_micros=p_actual,settled_at=now() WHERE owner_uid=p_uid AND operation_id=p_operation;
 UPDATE waitly_spend_budgets SET reserved_micros=reserved_micros-r.estimated_micros,charged_micros=charged_micros+p_actual
 WHERE owner_uid=p_uid AND billing_reference=ref;
 -- Never discard an overrun or pretend it did not cost money.
 RETURN CASE WHEN p_actual>r.estimated_micros THEN 'overrun' ELSE 'settled' END;
END; $$;
REVOKE ALL ON TABLE public.waitly_commercial_settings,public.waitly_research_usage_monthly,
 public.waitly_spend_budgets,public.waitly_spend_reservations FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waitly_commercial_plan(text),public.waitly_research_cap(text,text),
 public.waitly_take_research(text,text),public.waitly_charge_research(),public.waitly_research_usage(text),
 public.waitly_reserve_spend(text,uuid,bigint),public.waitly_settle_spend(text,uuid,bigint) FROM PUBLIC;
COMMIT;
