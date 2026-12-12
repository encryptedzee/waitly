\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.ga_assert(ok boolean,msg text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'GA assertion: %',msg; END IF; END $$;
BEGIN;
UPDATE waitly_ga_settings SET enabled=false;
UPDATE waitly_connect_settings SET enabled=false;
UPDATE waitly_commercial_settings SET paid_entitlements_enabled=false,paid_spend_enabled=false;
DO $$
DECLARE u text:='neon:ga-owner'; x text:='neon:ga-other'; h text:=repeat('a',64); h2 text:=repeat('b',64); l uuid:=gen_random_uuid(); m uuid:=gen_random_uuid();
BEGIN
 INSERT INTO waitly_account_subscriptions(owner_uid,plan,status,valid_from,expires_at,verified_at,billing_reference) VALUES
 (u,'business','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','ga-test'),
 (x,'business','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','ga-other');
 PERFORM pg_temp.ga_assert(waitly_ga_start(u,'123',h)='disabled','closed default');
 UPDATE waitly_ga_settings SET enabled=true;
 UPDATE waitly_connect_settings SET enabled=true;
 UPDATE waitly_commercial_settings SET paid_entitlements_enabled=true;
 PERFORM pg_temp.ga_assert(waitly_ga_start(u,'123',h)='started','start');
 PERFORM pg_temp.ga_assert(waitly_ga_claim_oauth(x,h,l) IS NULL,'state owner');
 PERFORM pg_temp.ga_assert(waitly_ga_claim_oauth(u,h,l)='123','bound property');
 PERFORM pg_temp.ga_assert(waitly_ga_claim_oauth(u,h,m) IS NULL,'one use');
 PERFORM pg_temp.ga_assert(NOT waitly_ga_save_grant(u,m,repeat('c',60),'Property','UTC',true),'wrong lease');
 PERFORM pg_temp.ga_assert(waitly_ga_save_grant(u,l,repeat('c',60),'Property','UTC',true),'save grant');
 PERFORM pg_temp.ga_assert(waitly_ga_start(u,'456',h2)='conflict','disconnect before property switch');
 PERFORM pg_temp.ga_assert(waitly_ga_claim_report(x,m) IS NULL,'isolated report');
 PERFORM pg_temp.ga_assert(waitly_ga_claim_report(u,l)->>'propertyId'='123','claim report');
 PERFORM pg_temp.ga_assert(waitly_ga_claim_report(u,m) IS NULL,'concurrent report blocked');
 PERFORM pg_temp.ga_assert(waitly_ga_save_grant(u,l,repeat('d',60),'Property','UTC',false),'refresh saved');
 PERFORM pg_temp.ga_assert(waitly_ga_finish(u,l,true,false),'finish');
 PERFORM pg_temp.ga_assert(waitly_ga_claim_report(u,m) IS NULL,'report frequency');
 UPDATE waitly_ga_connections SET last_attempt_at=now()-interval '2 minutes' WHERE owner_uid=u;
 PERFORM pg_temp.ga_assert(waitly_ga_claim_report(u,m) IS NOT NULL,'next report');
 UPDATE waitly_account_subscriptions SET status='revoked' WHERE owner_uid=u;
 PERFORM pg_temp.ga_assert(NOT waitly_ga_finish(u,m,true,false),'downgrade blocks output');
 PERFORM pg_temp.ga_assert(waitly_ga_disconnect(u),'disconnect after downgrade');
 PERFORM pg_temp.ga_assert(NOT waitly_ga_save_grant(u,m,repeat('e',60),'Property','UTC',true),'revoked lease cannot write');
 PERFORM pg_temp.ga_assert((SELECT status='revoked' AND refresh_ciphertext IS NULL AND property_name IS NULL AND last_read_at IS NULL FROM waitly_ga_connections WHERE owner_uid=u),'credential removed');
 PERFORM pg_temp.ga_assert(NOT EXISTS(SELECT 1 FROM waitly_product_snapshots s JOIN waitly_connections c ON c.id=s.connection_id WHERE c.owner_uid=u),'no fabricated snapshots');
END $$;
ROLLBACK;
