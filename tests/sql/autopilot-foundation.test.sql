\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.monitor_assert(ok boolean,msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Autopilot assertion failed: %',msg; END IF; END $$;
BEGIN;
DO $$
DECLARE u text:='neon:monitor-test'; outsider text:='neon:monitor-other'; cid uuid:=gen_random_uuid(); aid uuid:=gen_random_uuid(); bid uuid:=gen_random_uuid(); gid uuid:=gen_random_uuid(); d date:=(now() AT TIME ZONE 'UTC')::date; r waitly_monitor_runs%ROWTYPE;
BEGIN
 INSERT INTO waitly_account_subscriptions(owner_uid,plan,status,valid_from,expires_at,verified_at,billing_reference)
 VALUES(u,'business','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','monitor-test'),(outsider,'business','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','monitor-other');
 UPDATE waitly_commercial_settings SET paid_entitlements_enabled=true;
 UPDATE waitly_connect_settings SET enabled=true;
 PERFORM pg_temp.monitor_assert(waitly_create_connection(u,cid,'Synthetic store',repeat('x',40))='created','connection fixture');
 FOR i IN 1..50 LOOP
  PERFORM pg_temp.monitor_assert(waitly_ingest_snapshot(cid,repeat('x',40),'zero-'||i,repeat('a',64),'zero','Idle product',d-i,0,0)='saved','zero observation');
 END LOOP;
 FOR i IN 1..14 LOOP
  PERFORM pg_temp.monitor_assert(waitly_ingest_snapshot(cid,repeat('x',40),'low-'||i,repeat('a',64),'low','Low conversion',d-i,75,CASE WHEN i<=7 THEN 0 ELSE 2 END)='saved','low observation');
 END LOOP;
 PERFORM pg_temp.monitor_assert(waitly_ingest_snapshot(cid,repeat('x',40),'gap-1',repeat('a',64),'gap','Coverage gap',d-2,0,0)='saved','gap observation');
 PERFORM pg_temp.monitor_assert(waitly_create_monitor(u,aid,cid,'zero','Daily idle')='disabled','closed default');
 PERFORM pg_temp.monitor_assert((waitly_run_monitor_batch()->>'enabled')::boolean=false,'disabled batch');
 UPDATE waitly_autopilot_settings SET enabled=true;
 PERFORM pg_temp.monitor_assert(waitly_create_monitor(outsider,gen_random_uuid(),cid,'zero','Unauthorized')='not_found','owner isolation');
 PERFORM pg_temp.monitor_assert(waitly_create_monitor(u,aid,cid,'zero','Daily idle')='created','assignment approved');
 PERFORM pg_temp.monitor_assert(waitly_create_monitor(u,gen_random_uuid(),cid,'zero','Duplicate')='duplicate','unique active responsibility');
 PERFORM pg_temp.monitor_assert(waitly_create_monitor(u,bid,cid,'low','Daily low')='created','second assignment');
 PERFORM pg_temp.monitor_assert(waitly_create_monitor(u,gid,cid,'gap','Daily coverage')='created','third assignment');
 PERFORM pg_temp.monitor_assert(waitly_monitor_state(outsider,aid,'pause')='not_found','cross-owner pause');
 PERFORM pg_temp.monitor_assert(waitly_monitor_state(u,bid,'pause')='paused','pause');
 PERFORM pg_temp.monitor_assert(waitly_run_monitor(bid)='not_due','paused task not run');
 PERFORM pg_temp.monitor_assert(waitly_monitor_state(u,bid,'resume')='active','resume');
 PERFORM pg_temp.monitor_assert(waitly_run_monitor(aid)='completed','50-day run');
 SELECT * INTO r FROM waitly_monitor_runs WHERE assignment_id=aid AND run_date=d;
 PERFORM pg_temp.monitor_assert(r.source_days=50 AND r.kinds=ARRAY['no_views'] AND r.notified_kinds=r.kinds,'true 50-day zero');
 PERFORM pg_temp.monitor_assert(waitly_run_monitor(aid)='not_due','same day idempotent');
 -- Prior-day persistent alert should be suppressed.
 INSERT INTO waitly_monitor_runs(assignment_id,run_date,through_date,source_days,week_views,week_purchases,prior_purchases,kinds,notified_kinds)
 VALUES(bid,d-1,d-2,14,525,0,14,ARRAY['low_conversion','purchases_down'],ARRAY['low_conversion','purchases_down']);
 PERFORM pg_temp.monitor_assert(waitly_run_monitor(bid)='completed','low conversion run');
 SELECT * INTO r FROM waitly_monitor_runs WHERE assignment_id=bid AND run_date=d;
 PERFORM pg_temp.monitor_assert(r.source_days=14 AND r.kinds=ARRAY['low_conversion','purchases_down'] AND cardinality(r.notified_kinds)=0,'persistent alerts suppressed');
 PERFORM pg_temp.monitor_assert(waitly_run_monitor(gid)='completed','missing coverage run');
 SELECT * INTO r FROM waitly_monitor_runs WHERE assignment_id=gid AND run_date=d;
 PERFORM pg_temp.monitor_assert(r.source_days=0 AND r.kinds=ARRAY['data_gap'],'missing is not zero');
 PERFORM pg_temp.monitor_assert(NOT waitly_read_monitor_notice(outsider,aid,d),'private notice');
 PERFORM pg_temp.monitor_assert(waitly_read_monitor_notice(u,aid,d),'owner read');
 PERFORM pg_temp.monitor_assert(waitly_monitor_state(u,gid,'cancel')='cancelled','cancel');
 PERFORM pg_temp.monitor_assert(waitly_monitor_state(u,gid,'resume')='conflict','cancel terminal');
 UPDATE waitly_account_subscriptions SET status='revoked' WHERE owner_uid=u;
 PERFORM pg_temp.monitor_assert(waitly_run_monitor(aid)='disabled','revocation blocks execution');
 PERFORM pg_temp.monitor_assert(waitly_monitor_state(u,aid,'pause')='paused','stop after downgrade');
 PERFORM pg_temp.monitor_assert(waitly_monitor_state(u,aid,'resume')='disabled','cannot resume after downgrade');
END $$;
ROLLBACK;
-- A disposable fixture for simultaneous scheduler executions.
BEGIN;
UPDATE waitly_commercial_settings SET paid_entitlements_enabled=true;
UPDATE waitly_connect_settings SET enabled=true;
UPDATE waitly_autopilot_settings SET enabled=true;
INSERT INTO waitly_account_subscriptions(owner_uid,plan,status,valid_from,expires_at,verified_at,billing_reference)
VALUES('neon:monitor-race','business','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','monitor-race');
SELECT waitly_create_connection('neon:monitor-race','00000000-0000-4000-8000-0000000000a1','Race source',repeat('x',40));
SELECT waitly_ingest_snapshot('00000000-0000-4000-8000-0000000000a1',repeat('x',40),'race-1',repeat('a',64),'sku','Race product',(now() AT TIME ZONE 'UTC')::date-1,0,0);
SELECT waitly_create_monitor('neon:monitor-race','00000000-0000-4000-8000-0000000000b1','00000000-0000-4000-8000-0000000000a1','sku','Race job');
COMMIT;
