BEGIN;
CREATE TABLE IF NOT EXISTS public.waitly_native_monitor_settings(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO public.waitly_native_monitor_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
-- Historical assignments deliberately retain the mapping identity even if the
-- owner removes it. Mapping IDs cannot be selected or recreated by the client.
CREATE TABLE IF NOT EXISTS public.waitly_native_monitors(
 id uuid PRIMARY KEY,
 owner_uid text NOT NULL CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 mapping_id uuid NOT NULL,
 label text NOT NULL CHECK(char_length(label) BETWEEN 1 AND 120 AND label=btrim(label) AND label!~'[[:cntrl:]]'),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused','cancelled')),
 approved_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 next_run_date date NOT NULL DEFAULT ((now() AT TIME ZONE 'UTC')::date),
 last_attempt_date date,
 CHECK(last_attempt_date IS NULL OR next_run_date>last_attempt_date)
);
CREATE UNIQUE INDEX IF NOT EXISTS waitly_native_monitor_open ON public.waitly_native_monitors(owner_uid,mapping_id) WHERE status<>'cancelled';
CREATE INDEX IF NOT EXISTS waitly_native_monitor_due ON public.waitly_native_monitors(next_run_date,id) WHERE status='active';
CREATE INDEX IF NOT EXISTS waitly_native_monitor_owner ON public.waitly_native_monitors(owner_uid);
CREATE TABLE IF NOT EXISTS public.waitly_native_monitor_runs(
 monitor_id uuid NOT NULL REFERENCES public.waitly_native_monitors(id),
 run_date date NOT NULL,
 lease_id uuid NOT NULL UNIQUE,
 started_at timestamptz NOT NULL DEFAULT now(),lease_until timestamptz NOT NULL DEFAULT now()+interval '2 minutes',
 status text NOT NULL CHECK(status IN ('running','completed','blocked','failed','stopped','abandoned')),
 through_date date,time_zone text CHECK(char_length(time_zone) BETWEEN 1 AND 100 AND time_zone!~'[[:cntrl:]]'),
 reported_days integer CHECK(reported_days BETWEEN 0 AND 50),
 week_viewed bigint CHECK(week_viewed BETWEEN 0 AND 7000000000),week_purchased bigint CHECK(week_purchased BETWEEN 0 AND 7000000000),
 kinds text[] NOT NULL DEFAULT '{}',notified_kinds text[] NOT NULL DEFAULT '{}',
 finished_at timestamptz,read_at timestamptz,
 PRIMARY KEY(monitor_id,run_date),
 CHECK(kinds<@ARRAY['quality','coverage_gap','reported_interest','check_zero','reported_trend','historical_gaps','no_pattern','source_unavailable','request_failed','interrupted']::text[]),
 CHECK(notified_kinds<@kinds),
 CHECK((status='running')=(finished_at IS NULL)),
 CHECK((status='completed')=(through_date IS NOT NULL AND time_zone IS NOT NULL AND reported_days IS NOT NULL)),
 CHECK((week_viewed IS NULL)=(week_purchased IS NULL)),
 CHECK(status='completed' OR (through_date IS NULL AND time_zone IS NULL AND reported_days IS NULL AND week_viewed IS NULL AND week_purchased IS NULL))
);
CREATE INDEX IF NOT EXISTS waitly_native_run_date ON public.waitly_native_monitor_runs(run_date);
CREATE OR REPLACE FUNCTION public.waitly_native_monitor_allowed(p_uid text) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE e boolean;
BEGIN
 SELECT enabled INTO e FROM waitly_native_monitor_settings WHERE singleton FOR SHARE;
 IF e IS DISTINCT FROM true THEN RETURN false; END IF;
 IF NOT waitly_autopilot_allowed(p_uid) THEN RETURN false; END IF;
 RETURN waitly_mapping_allowed(p_uid);
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_native_monitor_create(p_uid text,p_id uuid,p_mapping uuid,p_label text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF p_uid IS NULL OR p_id IS NULL OR p_mapping IS NULL OR p_label IS NULL OR char_length(p_label) NOT BETWEEN 1 AND 120 OR p_label<>btrim(p_label) OR p_label~'[[:cntrl:]]' THEN RETURN 'invalid'; END IF;
 IF NOT waitly_native_monitor_allowed(p_uid) THEN RETURN 'disabled'; END IF;
 -- Bound active work globally; this lock is shared by resume and worker.
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-native-monitor-global',0));
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-native-monitor-owner:'||p_uid,0));
 IF waitly_mapping_resolve(p_uid,p_mapping) IS NULL THEN RETURN 'unavailable'; END IF;
 IF EXISTS(SELECT 1 FROM waitly_native_monitors WHERE owner_uid=p_uid AND mapping_id=p_mapping AND status<>'cancelled') THEN RETURN 'conflict'; END IF;
 IF (SELECT count(*) FROM waitly_native_monitors WHERE status='active')>=20 OR
 (SELECT count(*) FROM waitly_native_monitors WHERE owner_uid=p_uid AND status='active')>=3 OR
 (SELECT count(*) FROM waitly_native_monitors WHERE owner_uid=p_uid)>=20 THEN RETURN 'limit'; END IF;
 INSERT INTO waitly_native_monitors(id,owner_uid,mapping_id,label) VALUES(p_id,p_uid,p_mapping,p_label);
 RETURN 'created';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_native_monitor_state(p_uid text,p_id uuid,p_action text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE a waitly_native_monitors%ROWTYPE; today date:=(now() AT TIME ZONE 'UTC')::date;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('pause','resume','cancel') THEN RETURN 'invalid'; END IF;
 IF p_action='resume' THEN
  IF NOT waitly_native_monitor_allowed(p_uid) THEN RETURN 'disabled'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('waitly-native-monitor-global',0));
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-native-monitor-owner:'||p_uid,0));
 SELECT * INTO a FROM waitly_native_monitors WHERE owner_uid=p_uid AND id=p_id FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF p_action='resume' AND a.status='paused' THEN
  IF waitly_mapping_resolve(p_uid,a.mapping_id) IS NULL THEN RETURN 'unavailable'; END IF;
  IF (SELECT count(*) FROM waitly_native_monitors WHERE status='active')>=20 OR
     (SELECT count(*) FROM waitly_native_monitors WHERE owner_uid=p_uid AND status='active')>=3 THEN RETURN 'limit'; END IF;
  UPDATE waitly_native_monitors SET status='active',updated_at=now(),next_run_date=GREATEST(today,COALESCE(last_attempt_date+1,today)) WHERE id=a.id;
  RETURN 'active';
 ELSIF (p_action='pause' AND a.status='active') OR (p_action='cancel' AND a.status<>'cancelled') THEN
  UPDATE waitly_native_monitors SET status=CASE WHEN p_action='pause' THEN 'paused' ELSE 'cancelled' END,updated_at=now() WHERE id=a.id;
  -- Fence publication immediately. Provider requests already in flight
  -- may complete but cannot deliver findings for a stopped run.
  UPDATE waitly_native_monitor_runs SET status='stopped',finished_at=now() WHERE monitor_id=a.id AND status='running';
  RETURN CASE WHEN p_action='pause' THEN 'paused' ELSE 'cancelled' END;
 END IF;
 RETURN 'conflict';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_native_monitor_claim(p_lease uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE a waitly_native_monitors%ROWTYPE; e boolean; today date:=(now() AT TIME ZONE 'UTC')::date; claim jsonb; flags text[];
BEGIN
 IF p_lease IS NULL THEN RETURN jsonb_build_object('status','invalid'); END IF;
 SELECT enabled INTO e FROM waitly_native_monitor_settings WHERE singleton FOR SHARE;
 IF e IS DISTINCT FROM true THEN RETURN jsonb_build_object('status','disabled'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-native-monitor-global',0));
 DELETE FROM waitly_native_monitor_runs WHERE run_date<today-90;
 IF (SELECT count(*) FROM waitly_native_monitor_runs WHERE run_date=today)>=20 THEN RETURN jsonb_build_object('status','limit'); END IF;
 -- Pick only currently entitled accounts. All gates and source bindings
 -- are checked again before any external access. Expired subscriptions are
 -- skipped until their verified current-period projection is synchronized.
 SELECT m.* INTO a FROM waitly_native_monitors m JOIN waitly_account_subscriptions s ON s.owner_uid=m.owner_uid
 WHERE m.status='active' AND m.next_run_date<=today AND s.plan='business' AND s.status='active'
 AND s.valid_from<=now() AND s.expires_at>now() AND s.verified_at<=now() AND length(trim(s.billing_reference))>0
 ORDER BY m.next_run_date,m.id LIMIT 1;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','idle'); END IF;
 IF NOT waitly_native_monitor_allowed(a.owner_uid) THEN RETURN jsonb_build_object('status','disabled'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-native-monitor-owner:'||a.owner_uid,0));
 SELECT * INTO a FROM waitly_native_monitors WHERE id=a.id FOR UPDATE;
 IF NOT FOUND OR a.status<>'active' OR a.next_run_date>today OR EXISTS(SELECT 1 FROM waitly_native_monitor_runs WHERE monitor_id=a.id AND run_date=today) THEN RETURN jsonb_build_object('status','idle'); END IF;
 UPDATE waitly_native_monitor_runs SET status='abandoned',finished_at=now(),kinds=ARRAY['interrupted']::text[]
 WHERE monitor_id=a.id AND status='running' AND lease_until<=now();
 -- Claim spends the day's attempt even if the provider fails or the worker
 -- stops. No unbounded retries or repeated network access after a crash.
 INSERT INTO waitly_native_monitor_runs(monitor_id,run_date,lease_id,status) VALUES(a.id,today,p_lease,'running');
 UPDATE waitly_native_monitors SET last_attempt_date=today,next_run_date=today+1,updated_at=now() WHERE id=a.id;
 claim:=waitly_mapping_claim_report(a.owner_uid,a.mapping_id,p_lease);
 IF claim IS NULL THEN
  flags:=CASE WHEN EXISTS(SELECT 1 FROM waitly_native_monitor_runs WHERE monitor_id=a.id AND run_date>=today-7 AND run_date<today AND 'source_unavailable'=ANY(notified_kinds)) THEN '{}'::text[] ELSE ARRAY['source_unavailable']::text[] END;
  UPDATE waitly_native_monitor_runs SET status='blocked',kinds=ARRAY['source_unavailable']::text[],notified_kinds=flags,finished_at=now() WHERE lease_id=p_lease;
  RETURN jsonb_build_object('status','blocked');
 END IF;
 RETURN jsonb_build_object('status','claimed','id',a.id,'ownerUid',a.owner_uid,'mappingId',a.mapping_id,'result',claim);
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_native_monitor_finish(p_uid text,p_id uuid,p_lease uuid,p_result text,p_through date,p_zone text,p_days integer,p_views bigint,p_purchases bigint,p_kinds jsonb) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE a waitly_native_monitors%ROWTYPE; r waitly_native_monitor_runs%ROWTYPE; kinds_now text[]; notices text[]; k text;
BEGIN
 IF p_result IS NULL OR p_result NOT IN ('completed','failed') OR p_lease IS NULL THEN RETURN 'invalid'; END IF;
 -- Success only for a still-active paid responsibility; errors can clean
 -- up a lease after revocation or downgrade without granting access.
 IF p_result='completed' AND NOT waitly_native_monitor_allowed(p_uid) THEN RETURN 'disabled'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-native-monitor-owner:'||p_uid,0));
 SELECT * INTO a FROM waitly_native_monitors WHERE owner_uid=p_uid AND id=p_id FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 SELECT * INTO r FROM waitly_native_monitor_runs WHERE monitor_id=p_id AND lease_id=p_lease FOR UPDATE;
 IF NOT FOUND OR r.status<>'running' OR r.lease_until<=now() OR a.status<>'active' THEN RETURN 'stopped'; END IF;
 IF p_result='completed' THEN
  IF p_through IS NULL OR p_through>r.run_date OR p_through<r.run_date-5 OR p_zone IS NULL OR char_length(p_zone) NOT BETWEEN 1 AND 100 OR p_zone~'[[:cntrl:]]'
   OR p_days IS NULL OR p_days NOT BETWEEN 0 AND 50 OR (p_views IS NULL)<>(p_purchases IS NULL)
   OR (p_views IS NOT NULL AND (p_days<7 OR p_views NOT BETWEEN 0 AND 7000000000 OR p_purchases NOT BETWEEN 0 AND 7000000000))
   OR p_kinds IS NULL OR jsonb_typeof(p_kinds)<>'array' OR jsonb_array_length(p_kinds) NOT BETWEEN 1 AND 7 THEN RETURN 'invalid'; END IF;
  SELECT array_agg(DISTINCT v ORDER BY v) INTO kinds_now FROM jsonb_array_elements_text(p_kinds) v;
  IF NOT(kinds_now<@ARRAY['quality','coverage_gap','reported_interest','check_zero','reported_trend','historical_gaps','no_pattern']::text[]) THEN RETURN 'invalid'; END IF;
  IF waitly_mapping_finish_report(p_uid,a.mapping_id,p_lease) IS NULL THEN RETURN 'stopped'; END IF;
 ELSE
  kinds_now:=ARRAY['request_failed']::text[];
  p_through:=NULL;p_zone:=NULL;p_days:=NULL;p_views:=NULL;p_purchases:=NULL;
 END IF;
 SELECT COALESCE(array_agg(flag ORDER BY flag),'{}'::text[]) INTO notices FROM unnest(kinds_now) flag
 WHERE flag<>'no_pattern' AND NOT EXISTS(SELECT 1 FROM waitly_native_monitor_runs prev WHERE prev.monitor_id=a.id AND prev.run_date>=r.run_date-7 AND prev.run_date<r.run_date AND flag=ANY(prev.notified_kinds));
 UPDATE waitly_native_monitor_runs SET status=p_result,through_date=p_through,time_zone=p_zone,reported_days=p_days,week_viewed=p_views,week_purchased=p_purchases,kinds=kinds_now,notified_kinds=notices,finished_at=now() WHERE lease_id=p_lease;
 RETURN p_result;
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_native_monitor_read(p_uid text,p_id uuid,p_date date) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 UPDATE waitly_native_monitor_runs r SET read_at=COALESCE(r.read_at,now()) FROM waitly_native_monitors a
 WHERE a.id=r.monitor_id AND a.owner_uid=p_uid AND r.monitor_id=p_id AND r.run_date=p_date AND cardinality(r.notified_kinds)>0;
 RETURN FOUND;
END; $$;
REVOKE ALL ON TABLE public.waitly_native_monitor_settings,public.waitly_native_monitors,public.waitly_native_monitor_runs FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waitly_native_monitor_allowed(text),public.waitly_native_monitor_create(text,uuid,uuid,text),public.waitly_native_monitor_state(text,uuid,text),public.waitly_native_monitor_claim(uuid),public.waitly_native_monitor_finish(text,uuid,uuid,text,date,text,integer,bigint,bigint,jsonb),public.waitly_native_monitor_read(text,uuid,date) FROM PUBLIC;
COMMIT;
