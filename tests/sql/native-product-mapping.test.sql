\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.map_assert(ok boolean,msg text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Mapping assertion: %',msg; END IF; END $$;
BEGIN;
UPDATE waitly_mapping_settings SET enabled=false;
UPDATE waitly_connect_settings SET enabled=false;
UPDATE waitly_shopify_settings SET enabled=false;
UPDATE waitly_ga_settings SET enabled=false;
UPDATE waitly_commercial_settings SET paid_entitlements_enabled=false,paid_spend_enabled=false;
DO $$
DECLARE u text:='neon:map-owner'; x text:='neon:map-other'; m uuid:=gen_random_uuid(); n uuid:=gen_random_uuid(); lease uuid:=gen_random_uuid(); old_epoch uuid; p text:='gid://shopify/Product/123'; c jsonb;
BEGIN
 INSERT INTO waitly_account_subscriptions(owner_uid,plan,status,valid_from,expires_at,verified_at,billing_reference)
 VALUES(u,'business','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','map-test'),(x,'business','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','map-other');
 PERFORM pg_temp.map_assert(waitly_mapping_create(u,m,p,'SKU-123')='disabled','closed default');
 UPDATE waitly_mapping_settings SET enabled=true;
 UPDATE waitly_shopify_settings SET enabled=true;
 UPDATE waitly_ga_settings SET enabled=true;
 UPDATE waitly_connect_settings SET enabled=true;
 UPDATE waitly_commercial_settings SET paid_entitlements_enabled=true;
 INSERT INTO waitly_shopify_stores(owner_uid,shop,status,credential_ciphertext,access_expires_at,refresh_expires_at,catalog,last_read_at)
 VALUES(u,'mapping.myshopify.com','active',repeat('c',60),now()+interval '1 hour',now()+interval '90 days','[{"id":"gid://shopify/Product/123","title":"Product","status":"ACTIVE"},{"id":"gid://shopify/Product/456","title":"Draft","status":"DRAFT"},{"id":"gid://shopify/Product/789","title":"Other","status":"ACTIVE"}]',now());
 INSERT INTO waitly_ga_connections(owner_uid,property_id,status,refresh_ciphertext,property_name,time_zone) VALUES(u,'123','active',repeat('d',60),'Property','UTC');
 PERFORM pg_temp.map_assert(waitly_mapping_create(x,n,p,'SKU-123')='unavailable','other owner cannot map');
 PERFORM pg_temp.map_assert(waitly_mapping_create(u,n,'gid://shopify/Product/456','SKU-456')='unavailable','draft excluded');
 PERFORM pg_temp.map_assert(waitly_mapping_create(u,m,p,'SKU-123')='saved','confirmed mapping');
 PERFORM pg_temp.map_assert(waitly_mapping_create(u,n,'gid://shopify/Product/789','SKU-123')='conflict','no repeated item');
 PERFORM pg_temp.map_assert(waitly_mapping_resolve(x,m) IS NULL,'isolated mapping');
 PERFORM pg_temp.map_assert(jsonb_array_length(waitly_mapping_list(x,true)->'mappings')=0,'private list');
 PERFORM pg_temp.map_assert(waitly_mapping_list(u,true)->'context'->>'shopAuthorization' IS NULL,'no epoch exposure');
 c:=waitly_mapping_claim_report(u,m,lease);
 PERFORM pg_temp.map_assert(c->'mapping'->>'itemId'='SKU-123' AND c->'claim'->>'propertyId'='123','server-bound mapping');
 PERFORM pg_temp.map_assert(waitly_mapping_finish_report(u,m,lease)->>'productTitle'='Product','finish verifies source');
 UPDATE waitly_shopify_stores SET last_read_at=now()-interval '8 days' WHERE owner_uid=u;
 PERFORM pg_temp.map_assert(waitly_mapping_resolve(u,m) IS NULL,'stale catalog');
 UPDATE waitly_shopify_stores SET last_read_at=now() WHERE owner_uid=u;
 SELECT authorization_id INTO old_epoch FROM waitly_ga_connections WHERE owner_uid=u;
 UPDATE waitly_ga_connections SET refresh_ciphertext=repeat('e',60) WHERE owner_uid=u;
 PERFORM pg_temp.map_assert((SELECT authorization_id=old_epoch FROM waitly_ga_connections WHERE owner_uid=u),'rotation preserves epoch');
 PERFORM pg_temp.map_assert(waitly_ga_disconnect(u),'disconnect');
 PERFORM pg_temp.map_assert(waitly_mapping_resolve(u,m) IS NULL,'disconnect invalidates');
 UPDATE waitly_ga_connections SET status='active',refresh_ciphertext=repeat('f',60),property_name='Property',time_zone='UTC' WHERE owner_uid=u;
 PERFORM pg_temp.map_assert((SELECT authorization_id<>old_epoch FROM waitly_ga_connections WHERE owner_uid=u),'reauthorization changes epoch');
 PERFORM pg_temp.map_assert(waitly_mapping_resolve(u,m) IS NULL,'old mapping cannot revive');
 PERFORM pg_temp.map_assert(NOT waitly_mapping_remove(x,m),'foreign removal denied');
 PERFORM pg_temp.map_assert(waitly_mapping_remove(u,m),'remove stale mapping');
 PERFORM pg_temp.map_assert(waitly_mapping_create(u,n,p,'SKU-123')='saved','reconfirm');
 UPDATE waitly_ga_connections SET last_attempt_at=now()-interval '2 minutes' WHERE owner_uid=u;
 PERFORM pg_temp.map_assert(waitly_mapping_claim_report(u,n,lease) IS NOT NULL,'new claim');
 PERFORM pg_temp.map_assert(waitly_mapping_remove(u,n),'remove while report pending');
 PERFORM pg_temp.map_assert(waitly_mapping_finish_report(u,n,lease) IS NULL,'removed mapping cannot deliver report');
 PERFORM pg_temp.map_assert(waitly_ga_finish(u,lease,false,false),'release failed report lease');
 UPDATE waitly_account_subscriptions SET status='revoked' WHERE owner_uid=u;
 PERFORM pg_temp.map_assert(waitly_mapping_create(u,m,p,'SKU-123')='disabled','downgrade');
 PERFORM pg_temp.map_assert(NOT EXISTS(SELECT 1 FROM waitly_product_snapshots s JOIN waitly_connections c ON c.id=s.connection_id WHERE c.owner_uid=u),'no fabricated monitoring data');
END $$;
ROLLBACK;
