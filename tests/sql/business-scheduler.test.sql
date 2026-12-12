\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.sched_assert(ok boolean,msg text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Scheduler assertion: %',msg; END IF; END $$;
BEGIN;
UPDATE waitly_scheduler_settings SET enabled=false;
UPDATE waitly_native_monitor_settings SET enabled=false;
UPDATE waitly_mapping_settings SET enabled=false;
UPDATE waitly_autopilot_settings SET enabled=false;
UPDATE waitly_connect_settings SET enabled=false;
UPDATE waitly_shopify_settings SET enabled=false;
UPDATE waitly_ga_settings SET enabled=false;
UPDATE waitly_billing_settings SET receipt_import_enabled=false;
UPDATE waitly_commercial_settings SET paid_entitlements_enabled=false,paid_spend_enabled=false;
DO $$
DECLARE u text:='neon:scheduler-owner'; x text:='neon:scheduler-other'; b text:='neon:scheduler-bill'; m uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); l uuid:=gen_random_uuid(); l2 uuid:=gen_random_uuid(); today date:=(now() AT TIME ZONE 'UTC')::date; start_at timestamptz:=now()-interval '1 day'; end_at timestamptz; r jsonb;
BEGIN
 PERFORM pg_temp.sched_assert(waitly_catalog_claim(l)->>'status'='disabled','closed catalog');
 PERFORM pg_temp.sched_assert(waitly_sync_due_billing_batch()->>'status'='disabled','closed renewal');
 UPDATE waitly_scheduler_settings SET enabled=true;
 UPDATE waitly_native_monitor_settings SET enabled=true;
 UPDATE waitly_mapping_settings SET enabled=true;
 UPDATE waitly_autopilot_settings SET enabled=true;
 UPDATE waitly_connect_settings SET enabled=true;
 UPDATE waitly_shopify_settings SET enabled=true;
 UPDATE waitly_ga_settings SET enabled=true;
 UPDATE waitly_commercial_settings SET paid_entitlements_enabled=true;
 UPDATE waitly_billing_settings SET receipt_import_enabled=true;
 INSERT INTO waitly_account_subscriptions(owner_uid,plan,status,valid_from,expires_at,verified_at,billing_reference)
 VALUES(u,'business','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','scheduler-test');
 INSERT INTO waitly_shopify_stores(owner_uid,shop,status,credential_ciphertext,access_expires_at,refresh_expires_at,catalog,last_read_at)
 VALUES(u,'scheduler.myshopify.com','active',repeat('c',60),now()+interval '1 hour',now()+interval '90 days','[{"id":"gid://shopify/Product/123","title":"Product","status":"ACTIVE"}]',now()-interval '3 days');
 INSERT INTO waitly_ga_connections(owner_uid,property_id,status,refresh_ciphertext,property_name,time_zone) VALUES(u,'123','active',repeat('d',60),'Property','UTC');
 PERFORM pg_temp.sched_assert(waitly_mapping_create(u,m,'gid://shopify/Product/123','SKU-123')='saved','mapping');
 PERFORM pg_temp.sched_assert(waitly_native_monitor_create(u,a,m,'Daily review')='created','review');
 PERFORM pg_temp.sched_assert(waitly_catalog_claim(l)->>'status'='idle','no implicit consent');
 PERFORM pg_temp.sched_assert(waitly_catalog_approval(x,a,true)='disabled','foreign approval');
 PERFORM pg_temp.sched_assert(waitly_catalog_approval(u,a,true)='saved','explicit approval');
 r:=waitly_catalog_claim(l);
 PERFORM pg_temp.sched_assert(r->>'status'='claimed' AND r->>'ownerUid'=u,'owner claim');
 PERFORM pg_temp.sched_assert(waitly_catalog_active(u,l),'active lease');
 PERFORM pg_temp.sched_assert(waitly_catalog_claim(l2)->>'status'='idle','duplicate daily claim blocked');
 PERFORM pg_temp.sched_assert(waitly_catalog_approval(u,a,false)='saved','revoke consent');
 PERFORM pg_temp.sched_assert(NOT waitly_catalog_active(u,l),'no new calls');
 PERFORM pg_temp.sched_assert(waitly_catalog_finish(u,l,'[]',false,false)='stopped','publication fenced');
 PERFORM pg_temp.sched_assert((SELECT jsonb_array_length(catalog)=1 FROM waitly_shopify_stores WHERE owner_uid=u),'cache preserved');
 PERFORM pg_temp.sched_assert(waitly_catalog_approval(u,a,true)='saved','reapprove');
 UPDATE waitly_catalog_refresh_runs SET run_date=today-1 WHERE lease_id=l;
 UPDATE waitly_shopify_stores SET last_attempt_at=now()-interval '2 minutes' WHERE owner_uid=u;
 PERFORM pg_temp.sched_assert(waitly_catalog_claim(l2)->>'status'='claimed','next eligible day');
 PERFORM pg_temp.sched_assert(waitly_catalog_finish(u,l2,'[{"id":"gid://shopify/Product/123","title":"New title","status":"ACTIVE"}]',false,false)='completed','refresh saved');
 PERFORM pg_temp.sched_assert((SELECT catalog->0->>'title'='New title' AND last_read_at>=now()-interval '1 minute' FROM waitly_shopify_stores WHERE owner_uid=u),'fresh catalog');
 PERFORM pg_temp.sched_assert(waitly_catalog_claim(gen_random_uuid())->>'status'='idle','fresh cache and daily cap');
 -- A verified receipt already stored before the scheduler runs. No new
 -- budget is minted by the scheduler; fixture matches billing ledger policy.
 end_at:=((start_at AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC';
 INSERT INTO waitly_billing_periods(reference,owner_uid,plan,gross_minor,net_minor,other_cost_minor,budget_micros,starts_at,ends_at,verified_at,evidence_ref)
 VALUES('scheduler:period',b,'pro',900,900,0,1800000,start_at,end_at,start_at,'scheduler:evidence');
 INSERT INTO waitly_spend_budgets(owner_uid,billing_reference,period_start,period_end,cap_micros) VALUES(b,'billing:scheduler:period',start_at,end_at,1800000);
 r:=waitly_sync_due_billing_batch();
 PERFORM pg_temp.sched_assert((r->>'activated')::int>=1 AND waitly_commercial_plan(b)='pro','verified current period projected');
 PERFORM pg_temp.sched_assert((SELECT count(*)=1 FROM waitly_spend_budgets WHERE owner_uid=b),'no duplicate budget');
 PERFORM pg_temp.sched_assert((waitly_sync_due_billing_batch()->>'activated')::int=0,'idempotent rollover');
 PERFORM pg_temp.sched_assert(waitly_native_monitor_state(u,a,'pause')='paused','pause');
 PERFORM pg_temp.sched_assert(NOT waitly_catalog_consent(u),'paused responsibility cannot refresh');
END $$;
ROLLBACK;
