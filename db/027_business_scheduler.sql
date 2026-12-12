BEGIN;
ALTER TABLE public.waitly_native_monitors ADD COLUMN IF NOT EXISTS catalog_refresh_approved boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS public.waitly_scheduler_settings(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO public.waitly_scheduler_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.waitly_catalog_refresh_runs(
 owner_uid text NOT NULL CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 run_date date NOT NULL,lease_id uuid NOT NULL UNIQUE,
 status text NOT NULL CHECK(status IN ('running','completed','failed','stopped','abandoned')),
 started_at timestamptz NOT NULL DEFAULT now(),lease_until timestamptz NOT NULL DEFAULT now()+interval '2 minutes',
 finished_at timestamptz,
 PRIMARY KEY(owner_uid,run_date),CHECK((status='running')=(finished_at IS NULL))
);
CREATE INDEX IF NOT EXISTS waitly_catalog_refresh_day ON public.waitly_catalog_refresh_runs(run_date);
CREATE OR REPLACE FUNCTION public.waitly_scheduler_enabled() RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE e boolean;
BEGIN
 SELECT enabled INTO e FROM waitly_scheduler_settings WHERE singleton FOR SHARE;
 RETURN e IS TRUE;
END; $$;
-- Explicit opt-in is separate from approval to retrieve a daily GA report.
-- Existing responsibilities are NOT automatically opted in.
CREATE OR REPLACE FUNCTION public.waitly_catalog_approval(p_uid text,p_monitor uuid,p_approved boolean) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE a waitly_native_monitors%ROWTYPE;
BEGIN
 IF p_approved IS NULL OR p_monitor IS NULL THEN RETURN 'invalid'; END IF;
 IF p_approved AND NOT waitly_native_monitor_allowed(p_uid) THEN RETURN 'disabled'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-native-monitor-owner:'||p_uid,0));
 SELECT * INTO a FROM waitly_native_monitors WHERE owner_uid=p_uid AND id=p_monitor FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF p_approved AND (a.status<>'active' OR waitly_mapping_resolve(p_uid,a.mapping_id) IS NULL) THEN RETURN 'unavailable'; END IF;
 UPDATE waitly_native_monitors SET catalog_refresh_approved=p_approved,updated_at=now() WHERE id=a.id;
 RETURN 'saved';
END; $$;
-- Unlike mapping_resolve, this deliberately does not require a recent
-- catalog. Refresh is needed precisely when the cache is old. Both source
-- authorization epochs and an approved active responsibility must match.
CREATE OR REPLACE FUNCTION public.waitly_catalog_consent(p_uid text) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT waitly_scheduler_enabled() OR NOT waitly_native_monitor_allowed(p_uid) THEN RETURN false; END IF;
 RETURN EXISTS(SELECT 1 FROM waitly_native_monitors a
 JOIN waitly_product_mappings m ON m.id=a.mapping_id AND m.owner_uid=a.owner_uid
 JOIN waitly_shopify_stores s ON s.owner_uid=m.owner_uid AND s.shop=m.shop AND s.authorization_id=m.shop_authorization AND s.status='active'
 JOIN waitly_ga_connections g ON g.owner_uid=m.owner_uid AND g.property_id=m.property_id AND g.authorization_id=m.ga_authorization AND g.status='active'
 WHERE a.owner_uid=p_uid AND a.status='active' AND a.catalog_refresh_approved);
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_catalog_claim(p_lease uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE u text; c jsonb; today date:=(now() AT TIME ZONE 'UTC')::date;
BEGIN
 IF p_lease IS NULL THEN RETURN jsonb_build_object('status','invalid'); END IF;
 IF NOT waitly_scheduler_enabled() THEN RETURN jsonb_build_object('status','disabled'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-catalog-global',0));
 UPDATE waitly_catalog_refresh_runs SET status='abandoned',finished_at=now() WHERE status='running' AND lease_until<=now();
 DELETE FROM waitly_catalog_refresh_runs WHERE run_date<today-90;
 IF (SELECT count(*) FROM waitly_catalog_refresh_runs WHERE run_date=today)>=20 THEN RETURN jsonb_build_object('status','limit'); END IF;
 -- One stale store per invocation, one attempted refresh per owner per day.
 SELECT s.owner_uid INTO u FROM waitly_shopify_stores s
 JOIN waitly_account_subscriptions b ON b.owner_uid=s.owner_uid
 WHERE s.status='active' AND (s.last_read_at IS NULL OR s.last_read_at<=now()-interval '2 days')
 AND (s.lease_until IS NULL OR s.lease_until<=now())
 AND (s.last_attempt_at IS NULL OR s.last_attempt_at<=now()-interval '1 minute')
 AND b.plan='business' AND b.status='active' AND b.valid_from<=now() AND b.expires_at>now() AND b.verified_at<=now()
 AND length(trim(b.billing_reference))>0
 AND NOT EXISTS(SELECT 1 FROM waitly_catalog_refresh_runs r WHERE r.owner_uid=s.owner_uid AND r.run_date=today)
 AND EXISTS(SELECT 1 FROM waitly_native_monitors a JOIN waitly_product_mappings m ON m.id=a.mapping_id AND m.owner_uid=a.owner_uid
 JOIN waitly_ga_connections g ON g.owner_uid=m.owner_uid AND g.property_id=m.property_id AND g.authorization_id=m.ga_authorization AND g.status='active'
 WHERE a.owner_uid=s.owner_uid AND a.status='active' AND a.catalog_refresh_approved AND m.shop=s.shop AND m.shop_authorization=s.authorization_id)
 ORDER BY s.last_read_at NULLS FIRST,s.owner_uid LIMIT 1;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','idle'); END IF;
 -- Match the monitor owner lock order used for pause/cancel and approval.
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-native-monitor-owner:'||u,0));
 IF NOT waitly_catalog_consent(u) THEN RETURN jsonb_build_object('status','idle'); END IF;
 c:=waitly_shopify_claim_sync(u,p_lease);
 IF c IS NULL THEN RETURN jsonb_build_object('status','idle'); END IF;
 INSERT INTO waitly_catalog_refresh_runs(owner_uid,run_date,lease_id,status) VALUES(u,today,p_lease,'running');
 RETURN jsonb_build_object('status','claimed','ownerUid',u,'claim',c);
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_catalog_active(p_uid text,p_lease uuid) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT waitly_catalog_consent(p_uid) THEN RETURN false; END IF;
 RETURN EXISTS(SELECT 1 FROM waitly_catalog_refresh_runs r JOIN waitly_shopify_stores s ON s.owner_uid=r.owner_uid
 WHERE r.owner_uid=p_uid AND r.lease_id=p_lease AND r.status='running' AND r.lease_until>now() AND s.status='active' AND s.lease_id=p_lease AND s.lease_until>now());
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_catalog_finish(p_uid text,p_lease uuid,p_catalog jsonb,p_more boolean,p_reconnect boolean) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE r waitly_catalog_refresh_runs%ROWTYPE; outcome text:='failed'; saved boolean;
BEGIN
 IF p_lease IS NULL OR p_reconnect IS NULL THEN RETURN 'invalid'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-native-monitor-owner:'||p_uid,0));
 SELECT * INTO r FROM waitly_catalog_refresh_runs WHERE owner_uid=p_uid AND lease_id=p_lease FOR UPDATE;
 IF NOT FOUND OR r.status<>'running' OR r.lease_until<=now() THEN RETURN 'stopped'; END IF;
 IF p_catalog IS NOT NULL AND NOT p_reconnect AND p_more IS NOT NULL AND waitly_catalog_active(p_uid,p_lease) THEN
  saved:=waitly_shopify_finish(p_uid,p_lease,p_catalog,p_more,false);
  IF saved THEN outcome:='completed'; ELSE outcome:='stopped'; END IF;
 ELSE
  IF NOT waitly_catalog_active(p_uid,p_lease) THEN outcome:='stopped'; END IF;
  PERFORM waitly_shopify_finish(p_uid,p_lease,NULL,NULL,p_reconnect);
 END IF;
 IF p_catalog IS NOT NULL AND outcome<>'completed' THEN PERFORM waitly_shopify_finish(p_uid,p_lease,NULL,NULL,false); END IF;
 UPDATE waitly_catalog_refresh_runs SET status=outcome,finished_at=now() WHERE lease_id=p_lease;
 RETURN outcome;
END; $$;
-- Roll over already verified paid periods only. This creates no payment,
-- budget, or entitlement without the existing privileged receipt ledger.
CREATE OR REPLACE FUNCTION public.waitly_sync_due_billing_batch() RETURNS jsonb
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE u text; result text; done integer:=0; failed integer:=0; skipped integer:=0;
BEGIN
 IF NOT waitly_scheduler_enabled() OR NOT EXISTS(SELECT 1 FROM waitly_billing_settings WHERE singleton AND receipt_import_enabled)
 OR NOT EXISTS(SELECT 1 FROM waitly_commercial_settings WHERE singleton AND paid_entitlements_enabled) THEN RETURN jsonb_build_object('status','disabled','activated',0,'failed',0,'skipped',0); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-billing-scheduler',0));
 FOR u IN SELECT DISTINCT b.owner_uid FROM waitly_billing_periods b
 LEFT JOIN waitly_account_subscriptions s ON s.owner_uid=b.owner_uid
 WHERE b.status='paid' AND b.starts_at<=now() AND b.ends_at>now()
 AND (s.owner_uid IS NULL OR (s.billing_reference<>'billing:'||b.reference AND (s.status<>'active' OR s.expires_at<=now()) AND EXISTS(SELECT 1 FROM waitly_billing_periods old WHERE old.owner_uid=b.owner_uid AND 'billing:'||old.reference=s.billing_reference)))
 ORDER BY b.owner_uid LIMIT 25
 LOOP
  BEGIN
   result:=waitly_sync_billing(u);
   IF result='activated' THEN done:=done+1; ELSE skipped:=skipped+1; END IF;
  EXCEPTION WHEN OTHERS THEN failed:=failed+1;
  END;
 END LOOP;
 RETURN jsonb_build_object('status','completed','activated',done,'failed',failed,'skipped',skipped);
END; $$;
REVOKE ALL ON TABLE public.waitly_scheduler_settings,public.waitly_catalog_refresh_runs FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waitly_scheduler_enabled(),public.waitly_catalog_approval(text,uuid,boolean),public.waitly_catalog_consent(text),public.waitly_catalog_claim(uuid),public.waitly_catalog_active(text,uuid),public.waitly_catalog_finish(text,uuid,jsonb,boolean,boolean),public.waitly_sync_due_billing_batch() FROM PUBLIC;
COMMIT;
