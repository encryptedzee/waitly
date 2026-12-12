\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.shop_assert(ok boolean,msg text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Shopify assertion: %',msg; END IF; END $$;
BEGIN;
UPDATE waitly_shopify_settings SET enabled=false;
UPDATE waitly_connect_settings SET enabled=false;
UPDATE waitly_commercial_settings SET paid_entitlements_enabled=false,paid_spend_enabled=false;
DO $$
DECLARE u text:='neon:shopify-owner'; x text:='neon:shopify-other'; shop text:='pilot.myshopify.com'; h text:=repeat('a',64); h2 text:=repeat('b',64); l uuid:=gen_random_uuid(); m uuid:=gen_random_uuid();
BEGIN
 INSERT INTO waitly_account_subscriptions(owner_uid,plan,status,valid_from,expires_at,verified_at,billing_reference)
 VALUES(u,'business','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','shop-test'),(x,'business','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','shop-other');
 PERFORM pg_temp.shop_assert(waitly_shopify_start(u,shop,h)='disabled','closed default');
 UPDATE waitly_shopify_settings SET enabled=true;
 UPDATE waitly_connect_settings SET enabled=true;
 UPDATE waitly_commercial_settings SET paid_entitlements_enabled=true;
 PERFORM pg_temp.shop_assert(waitly_shopify_start(u,shop,h)='started','start');
 PERFORM pg_temp.shop_assert(waitly_shopify_claim_oauth(x,shop,h,l)='invalid','state owner');
 PERFORM pg_temp.shop_assert(waitly_shopify_claim_oauth(u,'other.myshopify.com',h,l)='invalid','state store');
 PERFORM pg_temp.shop_assert(waitly_shopify_claim_oauth(u,shop,h,l)='claimed','claim');
 PERFORM pg_temp.shop_assert(waitly_shopify_claim_oauth(u,shop,h,m)='invalid','single use');
 PERFORM pg_temp.shop_assert(NOT waitly_shopify_save_tokens(u,m,repeat('c',60),now()+interval '1 hour',now()+interval '90 days',true),'lease required');
 PERFORM pg_temp.shop_assert(waitly_shopify_save_tokens(u,l,repeat('c',60),now()+interval '1 hour',now()+interval '90 days',true),'activate');
 PERFORM pg_temp.shop_assert(waitly_shopify_start(x,shop,h2)='started','other pending does not reserve shop');
 PERFORM pg_temp.shop_assert(waitly_shopify_claim_oauth(x,shop,h2,m)='conflict','one authorized owner per shop');
 PERFORM pg_temp.shop_assert(waitly_shopify_claim_sync(u,l) IS NOT NULL,'catalog lease');
 PERFORM pg_temp.shop_assert(waitly_shopify_claim_sync(u,m) IS NULL,'concurrent rotation blocked');
 PERFORM pg_temp.shop_assert(waitly_shopify_save_tokens(u,l,repeat('d',60),now()+interval '1 hour',now()+interval '90 days',false),'rotation saved');
 PERFORM pg_temp.shop_assert(waitly_shopify_finish(u,l,'[{"id":"gid://shopify/Product/1","title":"Sample","status":"ACTIVE"}]',true,false),'catalog stored');
 PERFORM pg_temp.shop_assert(waitly_shopify_claim_sync(u,m) IS NULL,'refresh rate bound');
 UPDATE waitly_shopify_stores SET last_attempt_at=now()-interval '2 minutes' WHERE owner_uid=u;
 PERFORM pg_temp.shop_assert(waitly_shopify_claim_sync(u,m) IS NOT NULL,'next lease');
 UPDATE waitly_account_subscriptions SET status='revoked' WHERE owner_uid=u;
 PERFORM pg_temp.shop_assert(NOT waitly_shopify_save_tokens(u,m,repeat('e',60),now()+interval '1 hour',now()+interval '90 days',false),'downgrade blocks token writes');
 PERFORM pg_temp.shop_assert(waitly_shopify_disconnect(u),'disconnect after downgrade');
 PERFORM pg_temp.shop_assert(NOT waitly_shopify_finish(u,m,'[]',false,false),'revoked lease cannot write catalog');
 PERFORM pg_temp.shop_assert((SELECT status='revoked' AND credential_ciphertext IS NULL AND jsonb_array_length(catalog)=0 FROM waitly_shopify_stores WHERE owner_uid=u),'local credentials and cache removed');
END $$;
ROLLBACK;
