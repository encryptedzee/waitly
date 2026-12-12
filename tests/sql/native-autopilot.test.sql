\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.native_assert(ok boolean,msg text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Native monitor assertion: %',msg; END IF; END $$;
BEGIN;
UPDATE waitly_native_monitor_settings SET enabled=false;
UPDATE waitly_mapping_settings SET enabled=false;
UPDATE waitly_autopilot_settings SET enabled=false;
UPDATE waitly_connect_settings SET enabled=false;
UPDATE waitly_shopify_settings SET enabled=false;
UPDATE waitly_ga_settings SET enabled=false;
UPDATE waitly_commercial_settings SET paid_entitlements_enabled=false,paid_spend_enabled=false;
DO $$
DECLARE u text:='neon:native-monitor-owner'; x text:='neon:native-monitor-other'; m uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); l uuid:=gen_random_uuid(); l2 uuid:=gen_random_uuid(); l3 uuid:=gen_random_uuid(); today date:=(now() AT TIME ZONE 'UTC')::date; p text:='gid://shopify/Product/123'; r jsonb;
BEGIN
 INSERT INTO waitly_account_subscriptions(owner_uid,plan,status,valid_from,expires_at,verified_at,billing_reference)
 VALUES(u,'business','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','native-test');
 PERFORM pg_temp.native_assert(waitly_native_monitor_create(u,a,m,'Daily review')='disabled','closed default');
 PERFORM pg_temp.native_assert(waitly_native_monitor_claim(l)->>'status'='disabled','closed worker');
 UPDATE waitly_native_monitor_settings SET enabled=true;
 UPDATE waitly_mapping_settings SET enabled=true;
 UPDATE waitly_autopilot_settings SET enabled=true;
 UPDATE waitly_connect_settings SET enabled=true;
 UPDATE waitly_shopify_settings SET enabled=true;
 UPDATE waitly_ga_settings SET enabled=true;
 UPDATE waitly_commercial_settings SET paid_entitlements_enabled=true;
 INSERT INTO waitly_shopify_stores(owner_uid,shop,status,credential_ciphertext,access_expires_at,refresh_expires_at,catalog,last_read_at)
 VALUES(u,'native-monitor.myshopify.com','active',repeat('c',60),now()+interval '1 hour',now()+interval '90 days','[{"id":"gid://shopify/Product/123","title":"Product","status":"ACTIVE"}]',now());
 INSERT INTO waitly_ga_connections(owner_uid,property_id,status,refresh_ciphertext,property_name,time_zone) VALUES(u,'123','active',repeat('d',60),'Property','UTC');
 PERFORM pg_temp.native_assert(waitly_mapping_create(u,m,p,'SKU-123')='saved','mapping');
 PERFORM pg_temp.native_assert(waitly_native_monitor_create(x,b,m,'Other')='disabled','not entitled');
 PERFORM pg_temp.native_assert(waitly_native_monitor_create(u,a,m,'Daily review')='created','approved');
 PERFORM pg_temp.native_assert(waitly_native_monitor_create(u,b,m,'Duplicate')='conflict','one open review');
 r:=waitly_native_monitor_claim(l);
 PERFORM pg_temp.native_assert(r->>'status'='claimed' AND r->>'id'=a::text AND r->'result'->'mapping'->>'itemId'='SKU-123','claim binds approved mapping');
 PERFORM pg_temp.native_assert(waitly_native_monitor_claim(l2)->>'status'='idle','one daily attempt');
 PERFORM pg_temp.native_assert(waitly_native_monitor_finish(x,a,l,'completed',today-3,'UTC',50,100,1,'["reported_interest"]')='disabled','foreign finish');
 PERFORM pg_temp.native_assert(waitly_native_monitor_finish(u,a,l,'completed',today-3,'UTC',0,0,0,'["no_views"]')='invalid','no fabricated coverage');
 PERFORM pg_temp.native_assert(waitly_native_monitor_finish(u,a,l,'completed',today-3,'UTC',50,100,1,'["reported_interest"]')='completed','record report');
 PERFORM pg_temp.native_assert((SELECT status='completed' AND notified_kinds=ARRAY['reported_interest']::text[] FROM waitly_native_monitor_runs WHERE lease_id=l),'private notice');
 PERFORM pg_temp.native_assert(NOT waitly_native_monitor_read(x,a,today),'owner-only read');
 PERFORM pg_temp.native_assert(waitly_native_monitor_read(u,a,today),'read notice');
 -- Shift only this synthetic fixture to the prior day, preserving a daily
 -- attempt and testing cooldown and a fresh claim without a wall-clock wait.
 UPDATE waitly_native_monitor_runs SET run_date=today-1 WHERE lease_id=l;
 UPDATE waitly_native_monitors SET last_attempt_date=today-1,next_run_date=today WHERE id=a;
 UPDATE waitly_ga_connections SET last_attempt_at=now()-interval '2 minutes' WHERE owner_uid=u;
 PERFORM pg_temp.native_assert(waitly_native_monitor_claim(l2)->>'status'='claimed','next day');
 PERFORM pg_temp.native_assert(waitly_native_monitor_finish(u,a,l2,'completed',today-3,'UTC',50,100,1,'["reported_interest"]')='completed','next report');
 PERFORM pg_temp.native_assert((SELECT cardinality(notified_kinds)=0 FROM waitly_native_monitor_runs WHERE lease_id=l2),'cooldown');
 -- Pause an in-flight run and ensure neither resume nor old lease can
 -- publish it. The underlying Analytics lease is released by the worker.
 UPDATE waitly_native_monitor_runs SET run_date=today-2 WHERE lease_id=l2;
 UPDATE waitly_native_monitors SET last_attempt_date=today-1,next_run_date=today WHERE id=a;
 UPDATE waitly_ga_connections SET last_attempt_at=now()-interval '2 minutes' WHERE owner_uid=u;
 PERFORM pg_temp.native_assert(waitly_native_monitor_claim(l3)->>'status'='claimed','claim before pause');
 PERFORM pg_temp.native_assert(waitly_native_monitor_state(u,a,'pause')='paused','pause');
 PERFORM pg_temp.native_assert(waitly_native_monitor_state(u,a,'resume')='active','resume');
 PERFORM pg_temp.native_assert(waitly_native_monitor_finish(u,a,l3,'completed',today-3,'UTC',50,100,1,'["reported_interest"]')='stopped','old run fenced');
 PERFORM pg_temp.native_assert(waitly_ga_finish(u,l3,false,false),'release provider lease');
 PERFORM pg_temp.native_assert(waitly_native_monitor_claim(gen_random_uuid())->>'status'='idle','resume cannot repeat today');
 UPDATE waitly_account_subscriptions SET status='revoked' WHERE owner_uid=u;
 PERFORM pg_temp.native_assert(waitly_native_monitor_state(u,a,'cancel')='cancelled','stop after downgrade');
 PERFORM pg_temp.native_assert(NOT EXISTS(SELECT 1 FROM waitly_product_snapshots s JOIN waitly_connections c ON c.id=s.connection_id WHERE c.owner_uid=u),'no fabricated complete observations');
END $$;
ROLLBACK;
