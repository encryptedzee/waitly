BEGIN;
CREATE TABLE IF NOT EXISTS public.waitly_shopify_settings(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO public.waitly_shopify_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
-- Only one merchant-authorized store per owner in the initial pilot.
-- Pending OAuth attempts do not reserve a shop across owners.
CREATE TABLE IF NOT EXISTS public.waitly_shopify_oauth(
 owner_uid text PRIMARY KEY CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 shop text NOT NULL CHECK(shop~'^[a-z0-9][a-z0-9-]{0,62}\.myshopify\.com$'),
 state_hash text NOT NULL UNIQUE CHECK(state_hash~'^[a-f0-9]{64}$'),
 expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS public.waitly_shopify_stores(
 owner_uid text PRIMARY KEY CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 shop text NOT NULL UNIQUE CHECK(shop~'^[a-z0-9][a-z0-9-]{0,62}\.myshopify\.com$'),
 status text NOT NULL CHECK(status IN ('exchanging','active','reconnect','revoked')),
 credential_ciphertext text CHECK(char_length(credential_ciphertext) BETWEEN 30 AND 6000),
 access_expires_at timestamptz,refresh_expires_at timestamptz,
 lease_id uuid,lease_until timestamptz,last_attempt_at timestamptz,
 catalog jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(catalog)='array' AND jsonb_array_length(catalog)<=100),
 has_more boolean NOT NULL DEFAULT false,last_read_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((lease_id IS NULL)=(lease_until IS NULL)),
 CHECK((status='active')=(credential_ciphertext IS NOT NULL AND access_expires_at IS NOT NULL AND refresh_expires_at IS NOT NULL)),
 CHECK(access_expires_at IS NULL OR refresh_expires_at>access_expires_at)
);
CREATE OR REPLACE FUNCTION public.waitly_shopify_allowed(p_uid text) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE enabled_now boolean;
BEGIN
 SELECT enabled INTO enabled_now FROM waitly_shopify_settings WHERE singleton FOR SHARE;
 IF enabled_now IS DISTINCT FROM true THEN RETURN false; END IF;
 RETURN waitly_connect_allowed(p_uid);
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_shopify_start(p_uid text,p_shop text,p_state text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF p_uid IS NULL OR p_shop IS NULL OR p_shop!~'^[a-z0-9][a-z0-9-]{0,62}\.myshopify\.com$' OR p_state IS NULL OR p_state!~'^[a-f0-9]{64}$' THEN RETURN 'invalid'; END IF;
 IF NOT waitly_shopify_allowed(p_uid) THEN RETURN 'disabled'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-shopify-owner:'||p_uid,0));
 IF EXISTS(SELECT 1 FROM waitly_shopify_stores WHERE owner_uid=p_uid AND (shop<>p_shop OR status='active' OR lease_until>now())) THEN RETURN 'conflict'; END IF;
 INSERT INTO waitly_shopify_oauth(owner_uid,shop,state_hash,expires_at) VALUES(p_uid,p_shop,p_state,now()+interval '10 minutes')
 ON CONFLICT(owner_uid) DO UPDATE SET shop=EXCLUDED.shop,state_hash=EXCLUDED.state_hash,expires_at=EXCLUDED.expires_at;
 RETURN 'started';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_shopify_claim_oauth(p_uid text,p_shop text,p_state text,p_lease uuid) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE inserted text;
BEGIN
 IF p_lease IS NULL OR NOT waitly_shopify_allowed(p_uid) THEN RETURN 'disabled'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-shopify-owner:'||p_uid,0));
 DELETE FROM waitly_shopify_oauth WHERE owner_uid=p_uid AND shop=p_shop AND state_hash=p_state AND expires_at>now();
 IF NOT FOUND THEN RETURN 'invalid'; END IF;
 -- Unique shop prevents competing token rotations across Waitly owners.
 INSERT INTO waitly_shopify_stores(owner_uid,shop,status,lease_id,lease_until) VALUES(p_uid,p_shop,'exchanging',p_lease,now()+interval '2 minutes')
 ON CONFLICT(owner_uid) DO UPDATE SET status='exchanging',lease_id=EXCLUDED.lease_id,lease_until=EXCLUDED.lease_until
 WHERE waitly_shopify_stores.shop=p_shop AND waitly_shopify_stores.status<>'active' AND (waitly_shopify_stores.lease_until IS NULL OR waitly_shopify_stores.lease_until<=now())
 RETURNING owner_uid INTO inserted;
 RETURN CASE WHEN inserted IS NOT NULL THEN 'claimed' ELSE 'conflict' END;
EXCEPTION WHEN unique_violation THEN RETURN 'conflict';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_shopify_claim_sync(p_uid text,p_lease uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE s waitly_shopify_stores%ROWTYPE;
BEGIN
 IF p_lease IS NULL OR NOT waitly_shopify_allowed(p_uid) THEN RETURN NULL; END IF;
 UPDATE waitly_shopify_stores SET lease_id=p_lease,lease_until=now()+interval '2 minutes',last_attempt_at=now()
 WHERE owner_uid=p_uid AND status='active' AND (lease_until IS NULL OR lease_until<=now()) AND (last_attempt_at IS NULL OR last_attempt_at<=now()-interval '1 minute')
 RETURNING * INTO s;
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('shop',s.shop,'cipher',s.credential_ciphertext,'accessExpiresAt',s.access_expires_at,'refreshExpiresAt',s.refresh_expires_at);
END; $$;
-- Atomic compare-and-set on the leased store. Rotation is saved before any
-- catalog request. Revocation or a superseded lease cannot restore access.
CREATE OR REPLACE FUNCTION public.waitly_shopify_save_tokens(p_uid text,p_lease uuid,p_cipher text,p_access timestamptz,p_refresh timestamptz,p_release boolean) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF p_lease IS NULL OR p_cipher IS NULL OR char_length(p_cipher) NOT BETWEEN 30 AND 6000 OR p_access IS NULL OR p_refresh IS NULL OR p_release IS NULL OR p_access<=now() OR p_refresh<=p_access OR NOT waitly_shopify_allowed(p_uid) THEN RETURN false; END IF;
 UPDATE waitly_shopify_stores SET status='active',credential_ciphertext=p_cipher,access_expires_at=p_access,refresh_expires_at=p_refresh,
 lease_id=CASE WHEN p_release THEN NULL ELSE lease_id END,lease_until=CASE WHEN p_release THEN NULL ELSE lease_until END
 WHERE owner_uid=p_uid AND lease_id=p_lease AND lease_until>now() AND status IN ('exchanging','active');
 RETURN FOUND;
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_shopify_finish(p_uid text,p_lease uuid,p_catalog jsonb,p_more boolean,p_reconnect boolean) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF p_lease IS NULL OR p_reconnect IS NULL THEN RETURN false; END IF;
 IF p_catalog IS NOT NULL THEN
  IF p_reconnect OR p_more IS NULL OR jsonb_typeof(p_catalog)<>'array' OR jsonb_array_length(p_catalog)>100 OR NOT waitly_shopify_allowed(p_uid) THEN RETURN false; END IF;
  UPDATE waitly_shopify_stores SET catalog=p_catalog,has_more=p_more,last_read_at=now(),lease_id=NULL,lease_until=NULL WHERE owner_uid=p_uid AND status='active' AND lease_id=p_lease AND lease_until>now();
 ELSE
  UPDATE waitly_shopify_stores SET status=CASE WHEN p_reconnect OR status='exchanging' THEN 'reconnect' ELSE status END,
  credential_ciphertext=CASE WHEN p_reconnect OR status='exchanging' THEN NULL ELSE credential_ciphertext END,
  access_expires_at=CASE WHEN p_reconnect OR status='exchanging' THEN NULL ELSE access_expires_at END,
  refresh_expires_at=CASE WHEN p_reconnect OR status='exchanging' THEN NULL ELSE refresh_expires_at END,lease_id=NULL,lease_until=NULL
  WHERE owner_uid=p_uid AND lease_id=p_lease AND lease_until>now();
 END IF;
 RETURN FOUND;
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_shopify_disconnect(p_uid text) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE changed boolean;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-shopify-owner:'||p_uid,0));
 DELETE FROM waitly_shopify_oauth WHERE owner_uid=p_uid;
 changed:=FOUND;
 UPDATE waitly_shopify_stores SET status='revoked',credential_ciphertext=NULL,access_expires_at=NULL,refresh_expires_at=NULL,lease_id=NULL,lease_until=NULL,catalog='[]'::jsonb,has_more=false,last_read_at=NULL
 WHERE owner_uid=p_uid AND status<>'revoked';
 RETURN FOUND OR changed;
END; $$;
REVOKE ALL ON TABLE public.waitly_shopify_settings,public.waitly_shopify_oauth,public.waitly_shopify_stores FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waitly_shopify_allowed(text),public.waitly_shopify_start(text,text,text),public.waitly_shopify_claim_oauth(text,text,text,uuid),public.waitly_shopify_claim_sync(text,uuid),public.waitly_shopify_save_tokens(text,uuid,text,timestamptz,timestamptz,boolean),public.waitly_shopify_finish(text,uuid,jsonb,boolean,boolean),public.waitly_shopify_disconnect(text) FROM PUBLIC;
COMMIT;
