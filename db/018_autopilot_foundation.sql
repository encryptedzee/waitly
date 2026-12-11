BEGIN;
CREATE TABLE IF NOT EXISTS public.waitly_autopilot_settings(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false
);
INSERT INTO public.waitly_autopilot_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.waitly_monitor_assignments(
 id uuid PRIMARY KEY,
 owner_uid text NOT NULL CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 connection_id uuid NOT NULL REFERENCES public.waitly_connections(id),
 product_id text NOT NULL CHECK(product_id~'^[A-Za-z0-9_.:-]{1,100}$'),
 label text NOT NULL CHECK(char_length(label) BETWEEN 1 AND 120 AND label=btrim(label) AND label!~'[[:cntrl:]]'),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused','cancelled')),
 approved_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 next_run_date date NOT NULL DEFAULT ((now() AT TIME ZONE 'UTC')::date),
 last_run_date date,
 CHECK(last_run_date IS NULL OR next_run_date>last_run_date)
);
CREATE UNIQUE INDEX IF NOT EXISTS waitly_monitor_one_open ON public.waitly_monitor_assignments(owner_uid,connection_id,product_id) WHERE status<>'cancelled';
CREATE INDEX IF NOT EXISTS waitly_monitor_due ON public.waitly_monitor_assignments(next_run_date,id) WHERE status='active';
CREATE INDEX IF NOT EXISTS waitly_monitor_owner ON public.waitly_monitor_assignments(owner_uid);
CREATE TABLE IF NOT EXISTS public.waitly_monitor_runs(
 assignment_id uuid NOT NULL REFERENCES public.waitly_monitor_assignments(id),
 run_date date NOT NULL,
 through_date date NOT NULL CHECK(through_date=run_date-1),
 source_days integer NOT NULL CHECK(source_days BETWEEN 0 AND 50),
 week_views bigint CHECK(week_views>=0),
 week_purchases bigint CHECK(week_purchases>=0),
 prior_purchases bigint CHECK(prior_purchases>=0),
 kinds text[] NOT NULL DEFAULT '{}',
 notified_kinds text[] NOT NULL DEFAULT '{}',
 completed_at timestamptz NOT NULL DEFAULT now(),
 read_at timestamptz,
 PRIMARY KEY(assignment_id,run_date),
 CHECK(kinds<@ARRAY['data_gap','no_views','low_conversion','purchases_up','purchases_down','insufficient_history']::text[]),
 CHECK(notified_kinds<@kinds),
 CHECK((source_days>=7)=(week_views IS NOT NULL AND week_purchases IS NOT NULL)),
 CHECK((source_days>=14)=(prior_purchases IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS waitly_monitor_run_day ON public.waitly_monitor_runs(run_date);
-- Global pilot cap remains conservative; no schedule is registered in this package.
CREATE OR REPLACE FUNCTION public.waitly_autopilot_allowed(p_uid text) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE on_now boolean;
BEGIN
 SELECT enabled INTO on_now FROM waitly_autopilot_settings WHERE singleton FOR SHARE;
 IF NOT FOUND OR on_now IS DISTINCT FROM true THEN RETURN false; END IF;
 RETURN waitly_connect_allowed(p_uid);
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_create_monitor(p_uid text,p_id uuid,p_connection uuid,p_product text,p_label text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE total integer; active_count integer;
BEGIN
 IF p_uid IS NULL OR p_id IS NULL OR p_connection IS NULL OR p_product IS NULL OR p_product!~'^[A-Za-z0-9_.:-]{1,100}$'
 OR p_label IS NULL OR char_length(p_label) NOT BETWEEN 1 AND 120 OR p_label<>btrim(p_label) OR p_label~'[[:cntrl:]]' THEN RETURN 'invalid'; END IF;
 IF NOT waitly_autopilot_allowed(p_uid) THEN RETURN 'disabled'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-monitor-owner:'||p_uid,0));
 PERFORM 1 FROM waitly_connections WHERE id=p_connection AND owner_uid=p_uid AND status='active' FOR SHARE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM waitly_product_snapshots WHERE connection_id=p_connection AND product_id=p_product) THEN RETURN 'not_found'; END IF;
 IF EXISTS(SELECT 1 FROM waitly_monitor_assignments WHERE owner_uid=p_uid AND connection_id=p_connection AND product_id=p_product AND status<>'cancelled') THEN RETURN 'duplicate'; END IF;
 SELECT count(*)::integer,count(*) FILTER(WHERE status='active')::integer INTO total,active_count FROM waitly_monitor_assignments WHERE owner_uid=p_uid;
 IF total>=50 OR active_count>=20 THEN RETURN 'limit'; END IF;
 INSERT INTO waitly_monitor_assignments(id,owner_uid,connection_id,product_id,label) VALUES(p_id,p_uid,p_connection,p_product,p_label);
 RETURN 'created';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_monitor_state(p_uid text,p_id uuid,p_action text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE a waitly_monitor_assignments%ROWTYPE; active_count integer;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('pause','resume','cancel') THEN RETURN 'invalid'; END IF;
 IF p_action='resume' THEN
  IF NOT waitly_autopilot_allowed(p_uid) THEN RETURN 'disabled'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('waitly-monitor-owner:'||p_uid,0));
  SELECT * INTO a FROM waitly_monitor_assignments WHERE id=p_id AND owner_uid=p_uid;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  PERFORM 1 FROM waitly_connections WHERE id=a.connection_id AND owner_uid=p_uid AND status='active' FOR SHARE;
  IF NOT FOUND THEN RETURN 'disabled'; END IF;
 END IF;
 SELECT * INTO a FROM waitly_monitor_assignments WHERE id=p_id AND owner_uid=p_uid FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF p_action='pause' AND a.status='active' THEN
  UPDATE waitly_monitor_assignments SET status='paused',updated_at=now() WHERE id=p_id;
  RETURN 'paused';
 ELSIF p_action='cancel' AND a.status<>'cancelled' THEN
  UPDATE waitly_monitor_assignments SET status='cancelled',updated_at=now() WHERE id=p_id;
  RETURN 'cancelled';
 ELSIF p_action='resume' AND a.status='paused' THEN
  SELECT count(*)::integer INTO active_count FROM waitly_monitor_assignments WHERE owner_uid=p_uid AND status='active';
  IF active_count>=20 THEN RETURN 'limit'; END IF;
  UPDATE waitly_monitor_assignments SET status='active',next_run_date=GREATEST((now() AT TIME ZONE 'UTC')::date,COALESCE(last_run_date+1,(now() AT TIME ZONE 'UTC')::date)),updated_at=now() WHERE id=p_id;
  RETURN 'active';
 END IF;
 RETURN 'conflict';
END; $$;
-- No provider calls, sends or model inference. One atomic daily computation
-- shares the same window and thresholds as lib/business-monitoring.mjs.
CREATE OR REPLACE FUNCTION public.waitly_run_monitor(p_id uuid) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE a waitly_monitor_assignments%ROWTYPE; today date:=(now() AT TIME ZONE 'UTC')::date;
 days integer; wv bigint; wp bigint; pp bigint; allv bigint; allp bigint;
 flags text[]:='{}'; previous_flags text[]:='{}'; new_flags text[]:='{}'; flag text;
BEGIN
 -- All workers share this transaction lock, including direct invocation.
 -- It prevents concurrent execution exceeding the global daily pilot cap.
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-autopilot-global-run',0));
 SELECT * INTO a FROM waitly_monitor_assignments WHERE id=p_id;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF NOT waitly_autopilot_allowed(a.owner_uid) THEN RETURN 'disabled'; END IF;
 PERFORM 1 FROM waitly_connections WHERE id=a.connection_id AND owner_uid=a.owner_uid AND status='active' FOR SHARE;
 IF NOT FOUND THEN RETURN 'disabled'; END IF;
 SELECT * INTO a FROM waitly_monitor_assignments WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR a.status<>'active' OR a.next_run_date>today THEN RETURN 'not_due'; END IF;
 IF EXISTS(SELECT 1 FROM waitly_monitor_runs WHERE assignment_id=p_id AND run_date=today) THEN RETURN 'not_due'; END IF;
 IF (SELECT count(*) FROM waitly_monitor_runs WHERE run_date=today)>=100 THEN RETURN 'limit'; END IF;
 SELECT COALESCE(min(i) FILTER(WHERE s.event_id IS NULL),50)::integer INTO days
 FROM generate_series(0,49) AS n(i) LEFT JOIN waitly_product_snapshots s
 ON s.connection_id=a.connection_id AND s.product_id=a.product_id AND s.observed_date=today-1-i;
 IF days>=7 THEN
  SELECT COALESCE(sum(views) FILTER(WHERE observed_date>=today-7),0),COALESCE(sum(purchases) FILTER(WHERE observed_date>=today-7),0),
   COALESCE(sum(purchases) FILTER(WHERE observed_date BETWEEN today-14 AND today-8),0),COALESCE(sum(views),0),COALESCE(sum(purchases),0)
  INTO wv,wp,pp,allv,allp FROM waitly_product_snapshots
  WHERE connection_id=a.connection_id AND product_id=a.product_id AND observed_date BETWEEN today-days AND today-1;
  IF days<14 THEN pp:=NULL; END IF;
  IF days=50 AND allv=0 AND allp=0 THEN flags:=array_append(flags,'no_views'); END IF;
  IF wv>=100 AND wp*100<=wv THEN flags:=array_append(flags,'low_conversion'); END IF;
  IF days>=14 AND pp>=10 AND abs(wp-pp)*5>=pp THEN
   flags:=array_append(flags,CASE WHEN wp>pp THEN 'purchases_up' ELSE 'purchases_down' END);
  END IF;
  IF days<50 AND wv=0 AND wp=0 THEN flags:=array_append(flags,'insufficient_history'); END IF;
 ELSE flags:=ARRAY['data_gap']::text[];
 END IF;
 SELECT COALESCE(r.kinds,'{}') INTO previous_flags FROM waitly_monitor_runs r WHERE r.assignment_id=p_id ORDER BY r.run_date DESC LIMIT 1;
 previous_flags:=COALESCE(previous_flags,'{}');
 FOREACH flag IN ARRAY flags LOOP
  -- Notify newly detected conditions immediately; persistent conditions
  -- at most once every seven calendar days.
  IF NOT(flag=ANY(previous_flags)) OR NOT EXISTS(SELECT 1 FROM waitly_monitor_runs r
   WHERE r.assignment_id=p_id AND r.run_date>today-7 AND flag=ANY(r.notified_kinds)) THEN
   new_flags:=array_append(new_flags,flag);
  END IF;
 END LOOP;
 INSERT INTO waitly_monitor_runs(assignment_id,run_date,through_date,source_days,week_views,week_purchases,prior_purchases,kinds,notified_kinds)
 VALUES(p_id,today,today-1,days,wv,wp,pp,flags,new_flags);
 UPDATE waitly_monitor_assignments SET last_run_date=today,next_run_date=today+1,updated_at=now() WHERE id=p_id;
 -- Only new Autopilot run history is subject to this explicit rolling policy.
 -- No source product snapshots, Core outcomes or connection records removed.
 DELETE FROM waitly_monitor_runs WHERE assignment_id=p_id AND run_date<today-89;
 RETURN 'completed';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_run_monitor_batch() RETURNS jsonb
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE jid uuid; result text; done integer:=0; skipped integer:=0; failed integer:=0; cap_hit boolean:=false;
 today date:=(now() AT TIME ZONE 'UTC')::date;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-autopilot-global-run',0));
 IF NOT COALESCE((SELECT enabled FROM waitly_autopilot_settings WHERE singleton),false)
 OR NOT COALESCE((SELECT enabled FROM waitly_connect_settings WHERE singleton),false)
 OR NOT COALESCE((SELECT paid_entitlements_enabled FROM waitly_commercial_settings WHERE singleton),false) THEN
  RETURN jsonb_build_object('enabled',false,'completed',0,'skipped',0,'failed',0,'capReached',false);
 END IF;
 FOR jid IN SELECT a.id FROM waitly_monitor_assignments a
 JOIN waitly_connections c ON c.id=a.connection_id AND c.owner_uid=a.owner_uid AND c.status='active'
 JOIN waitly_account_subscriptions s ON s.owner_uid=a.owner_uid AND s.plan='business' AND s.status='active'
 AND s.valid_from<=now() AND s.expires_at>now() AND s.verified_at<=now() AND length(trim(s.billing_reference))>0
 WHERE a.status='active' AND a.next_run_date<=today ORDER BY a.next_run_date,a.id LIMIT 25
 LOOP
  BEGIN
   result:=waitly_run_monitor(jid);
   IF result='completed' THEN done:=done+1;
   ELSIF result='limit' THEN cap_hit:=true; EXIT;
   ELSE skipped:=skipped+1; END IF;
  EXCEPTION WHEN OTHERS THEN failed:=failed+1;
  END;
 END LOOP;
 RETURN jsonb_build_object('enabled',true,'completed',done,'skipped',skipped,'failed',failed,'capReached',cap_hit);
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_read_monitor_notice(p_uid text,p_id uuid,p_day date) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 UPDATE waitly_monitor_runs r SET read_at=COALESCE(r.read_at,now())
 FROM waitly_monitor_assignments a WHERE r.assignment_id=a.id AND a.owner_uid=p_uid AND a.id=p_id AND r.run_date=p_day AND cardinality(r.notified_kinds)>0;
 RETURN FOUND;
END; $$;
REVOKE ALL ON TABLE public.waitly_autopilot_settings,public.waitly_monitor_assignments,public.waitly_monitor_runs FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waitly_autopilot_allowed(text),public.waitly_create_monitor(text,uuid,uuid,text,text),
 public.waitly_monitor_state(text,uuid,text),public.waitly_run_monitor(uuid),public.waitly_run_monitor_batch(),
 public.waitly_read_monitor_notice(text,uuid,date) FROM PUBLIC;
COMMIT;
