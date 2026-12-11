\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.connect_assert(ok boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Connect assertion failed: %',msg; END IF; END $$;
BEGIN;
DO $$
DECLARE u text:='neon:connect-test'; pro text:='neon:connect-pro'; cid uuid:=gen_random_uuid(); c text:=repeat('x',40); d date:=(now() AT TIME ZONE 'UTC')::date-1; h text:=repeat('a',64); extra uuid; r jsonb;
BEGIN
 INSERT INTO waitly_account_subscriptions(owner_uid,plan,status,valid_from,expires_at,verified_at,billing_reference)
 VALUES(u,'business','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','connect-test-synthetic'),(pro,'pro','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','connect-pro-synthetic');
 PERFORM pg_temp.connect_assert(waitly_create_connection(u,cid,'Shop',c)='disabled','closed defaults');
 UPDATE waitly_commercial_settings SET paid_entitlements_enabled=true;
 UPDATE waitly_connect_settings SET enabled=true;
 PERFORM pg_temp.connect_assert(waitly_create_connection(pro,gen_random_uuid(),'Shop',c)='disabled','Pro blocked');
 PERFORM pg_temp.connect_assert(waitly_create_connection(u,cid,'Shop',c)='created','Business fixture connection');
 FOR i IN 1..4 LOOP PERFORM pg_temp.connect_assert(waitly_create_connection(u,gen_random_uuid(),'Extra '||i,c)='created','within connection cap'); END LOOP;
 PERFORM pg_temp.connect_assert(waitly_create_connection(u,gen_random_uuid(),'Sixth',c)='limit','connection cap');
 PERFORM pg_temp.connect_assert(waitly_ingest_snapshot(cid,c,'evt-1',h,'sku-1','Example',d,100,1)='saved','save daily snapshot');
 PERFORM pg_temp.connect_assert(waitly_ingest_snapshot(cid,c,'evt-1',h,'sku-1','Example',d,100,1)='duplicate','same event replay');
 PERFORM pg_temp.connect_assert(waitly_ingest_snapshot(cid,c,'evt-1',repeat('b',64),'sku-1','Example',d,100,2)='conflict','changed event');
 PERFORM pg_temp.connect_assert(waitly_ingest_snapshot(cid,c,'evt-2',h,'sku-1','Example',d,100,1)='conflict','same product day');
 PERFORM pg_temp.connect_assert(waitly_ingest_snapshot(cid,c,'evt-2',h,'sku-1','Example',d+1,100,1)='invalid','current incomplete day');
 PERFORM pg_temp.connect_assert(waitly_ingest_snapshot(cid,repeat('y',40),'evt-2',h,'sku-1','Example',d-1,0,0)='disabled','credential change');
 r:=waitly_connection_report(u,cid,'sku-1');
 PERFORM pg_temp.connect_assert(jsonb_array_length(r->'days')=1 AND r->>'throughDate'=d::text,'report preserves missing history');
 PERFORM pg_temp.connect_assert(waitly_connection_report(pro,cid,'sku-1') IS NULL,'cross-owner report');
 PERFORM pg_temp.connect_assert(NOT waitly_revoke_connection(pro,cid),'cross-owner revoke');
 UPDATE waitly_account_subscriptions SET status='revoked' WHERE owner_uid=u;
 PERFORM pg_temp.connect_assert(waitly_ingest_snapshot(cid,c,'evt-2',h,'sku-1','Example',d-1,0,0)='disabled','subscription revoked');
 PERFORM pg_temp.connect_assert(waitly_revoke_connection(u,cid),'owner can revoke after downgrade');
 PERFORM pg_temp.connect_assert((SELECT secret_ciphertext IS NULL AND status='revoked' FROM waitly_connections WHERE waitly_connections.id=cid),'secret removed');
 PERFORM pg_temp.connect_assert((SELECT count(*)=1 FROM waitly_product_snapshots WHERE connection_id=cid),'history preserved');
END $$;
ROLLBACK;
