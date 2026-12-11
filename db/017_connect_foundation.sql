BEGIN;
CREATE TABLE IF NOT EXISTS public.waitly_connect_settings(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false
);
INSERT INTO public.waitly_connect_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.waitly_connections(
 id uuid PRIMARY KEY,
 owner_uid text NOT NULL CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 provider text NOT NULL DEFAULT 'webhook' CHECK(provider='webhook'),
 label text NOT NULL CHECK(char_length(label) BETWEEN 1 AND 120 AND label=btrim(label) AND label!~'[[:cntrl:]]'),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')),
 secret_ciphertext text,
 created_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz,
 last_received_at timestamptz,
 CHECK((status='active' AND secret_ciphertext IS NOT NULL AND char_length(secret_ciphertext) BETWEEN 20 AND 1000 AND revoked_at IS NULL)
 OR (status='revoked' AND secret_ciphertext IS NULL AND revoked_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS waitly_connections_owner_idx ON public.waitly_connections(owner_uid,status);
CREATE TABLE IF NOT EXISTS public.waitly_product_snapshots(
 connection_id uuid NOT NULL REFERENCES public.waitly_connections(id),
 event_id text NOT NULL CHECK(event_id~'^[A-Za-z0-9_.:-]{1,100}$'),
 payload_hash char(64) NOT NULL CHECK(payload_hash~'^[a-f0-9]{64}$'),
 product_id text NOT NULL CHECK(product_id~'^[A-Za-z0-9_.:-]{1,100}$'),
 product_name text NOT NULL CHECK(char_length(product_name) BETWEEN 1 AND 120 AND product_name=btrim(product_name) AND product_name!~'[[:cntrl:]]'),
 observed_date date NOT NULL,
 views integer NOT NULL CHECK(views BETWEEN 0 AND 1000000000),
 purchases integer NOT NULL CHECK(purchases BETWEEN 0 AND 1000000000),
 received_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(connection_id,event_id),
 UNIQUE(connection_id,product_id,observed_date)
);
-- Lock the release settings and subscription before changing any connector.
-- Until verified organization membership exists, this foundation is owner-only.
CREATE OR REPLACE FUNCTION public.waitly_connect_allowed(p_uid text) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE enabled_now boolean; paid boolean; s waitly_account_subscriptions%ROWTYPE;
BEGIN
 SELECT enabled INTO enabled_now FROM waitly_connect_settings WHERE singleton FOR SHARE;
 IF NOT FOUND OR enabled_now IS DISTINCT FROM true THEN RETURN false; END IF;
 SELECT paid_entitlements_enabled INTO paid FROM waitly_commercial_settings WHERE singleton FOR SHARE;
 IF NOT FOUND OR paid IS DISTINCT FROM true THEN RETURN false; END IF;
 SELECT * INTO s FROM waitly_account_subscriptions WHERE owner_uid=p_uid FOR SHARE;
 RETURN FOUND AND s.plan='business' AND s.status='active' AND s.valid_from<=now() AND s.expires_at>now()
  AND s.verified_at<=now() AND length(trim(s.billing_reference))>0;
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_create_connection(p_uid text,p_id uuid,p_label text,p_cipher text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE total integer; active integer;
BEGIN
 IF p_uid IS NULL OR p_id IS NULL OR p_label IS NULL OR char_length(p_label) NOT BETWEEN 1 AND 120 OR p_label<>btrim(p_label)
 OR p_label~'[[:cntrl:]]' OR p_cipher IS NULL OR char_length(p_cipher) NOT BETWEEN 20 AND 1000 THEN RETURN 'invalid'; END IF;
 IF NOT waitly_connect_allowed(p_uid) THEN RETURN 'disabled'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-connect:'||p_uid,0));
 SELECT count(*)::integer,count(*) FILTER(WHERE status='active')::integer INTO total,active FROM waitly_connections WHERE owner_uid=p_uid;
 IF total>=20 OR active>=5 THEN RETURN 'limit'; END IF;
 INSERT INTO waitly_connections(id,owner_uid,label,secret_ciphertext) VALUES(p_id,p_uid,p_label,p_cipher);
 RETURN 'created';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_revoke_connection(p_uid text,p_id uuid) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 UPDATE waitly_connections SET status='revoked',secret_ciphertext=NULL,revoked_at=now()
 WHERE id=p_id AND owner_uid=p_uid AND status='active';
 RETURN FOUND;
END; $$;
-- Called only by the authenticated-signature server route. Signature checking
-- is intentionally outside SQL; entitlement, revocation, dedup and caps are
-- rechecked in this transaction. One immutable daily aggregate per product.
CREATE OR REPLACE FUNCTION public.waitly_ingest_snapshot(p_id uuid,p_cipher text,p_event text,p_hash text,p_product text,p_name text,p_day date,p_views integer,p_purchases integer) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE c waitly_connections%ROWTYPE; old_hash text; total integer; products integer; today date;
BEGIN
 IF p_id IS NULL OR p_cipher IS NULL OR p_event IS NULL OR p_event!~'^[A-Za-z0-9_.:-]{1,100}$'
 OR p_hash IS NULL OR p_hash!~'^[a-f0-9]{64}$' OR p_product IS NULL OR p_product!~'^[A-Za-z0-9_.:-]{1,100}$'
 OR p_name IS NULL OR char_length(p_name) NOT BETWEEN 1 AND 120 OR p_name<>btrim(p_name) OR p_name~'[[:cntrl:]]'
 OR p_day IS NULL OR p_views IS NULL OR p_views NOT BETWEEN 0 AND 1000000000 OR p_purchases IS NULL OR p_purchases NOT BETWEEN 0 AND 1000000000 THEN RETURN 'invalid'; END IF;
 today:=(now() AT TIME ZONE 'UTC')::date;
 IF p_day>=today OR p_day<today-90 THEN RETURN 'invalid'; END IF;
 SELECT * INTO c FROM waitly_connections WHERE id=p_id;
 IF NOT FOUND OR NOT waitly_connect_allowed(c.owner_uid) THEN RETURN 'disabled'; END IF;
 SELECT * INTO c FROM waitly_connections WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR c.status<>'active' OR c.secret_ciphertext IS DISTINCT FROM p_cipher THEN RETURN 'disabled'; END IF;
 SELECT payload_hash INTO old_hash FROM waitly_product_snapshots WHERE connection_id=p_id AND event_id=p_event;
 IF FOUND THEN RETURN CASE WHEN old_hash=p_hash THEN 'duplicate' ELSE 'conflict' END; END IF;
 IF EXISTS(SELECT 1 FROM waitly_product_snapshots WHERE connection_id=p_id AND product_id=p_product AND observed_date=p_day) THEN RETURN 'conflict'; END IF;
 SELECT count(*)::integer INTO total FROM waitly_product_snapshots WHERE connection_id=p_id;
 IF total>=18000 THEN RETURN 'limit'; END IF;
 IF NOT EXISTS(SELECT 1 FROM waitly_product_snapshots WHERE connection_id=p_id AND product_id=p_product) THEN
  SELECT count(DISTINCT product_id)::integer INTO products FROM waitly_product_snapshots WHERE connection_id=p_id;
  IF products>=200 THEN RETURN 'limit'; END IF;
 END IF;
 INSERT INTO waitly_product_snapshots(connection_id,event_id,payload_hash,product_id,product_name,observed_date,views,purchases)
 VALUES(p_id,p_event,p_hash,p_product,p_name,p_day,p_views,p_purchases);
 UPDATE waitly_connections SET last_received_at=now() WHERE id=p_id;
 RETURN 'saved';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_connection_report(p_uid text,p_id uuid,p_product text) RETURNS jsonb
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE product_name text; observations jsonb; through_date date;
BEGIN
 IF NOT waitly_connect_allowed(p_uid) THEN RETURN NULL; END IF;
 PERFORM 1 FROM waitly_connections WHERE id=p_id AND owner_uid=p_uid AND status='active' FOR SHARE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT s.product_name INTO product_name FROM waitly_product_snapshots s WHERE connection_id=p_id AND product_id=p_product ORDER BY observed_date DESC LIMIT 1;
 IF NOT FOUND THEN RETURN NULL; END IF;
 through_date:=(now() AT TIME ZONE 'UTC')::date-1;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('date',observed_date,'complete',true,'views',views,'purchases',purchases) ORDER BY observed_date),'[]'::jsonb)
 INTO observations FROM waitly_product_snapshots WHERE connection_id=p_id AND product_id=p_product AND observed_date BETWEEN through_date-49 AND through_date;
 RETURN jsonb_build_object('connectionId',p_id,'productId',p_product,'productName',product_name,'throughDate',through_date,'days',observations);
END; $$;
REVOKE ALL ON TABLE public.waitly_connect_settings,public.waitly_connections,public.waitly_product_snapshots FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waitly_connect_allowed(text),public.waitly_create_connection(text,uuid,text,text),
 public.waitly_revoke_connection(text,uuid),public.waitly_ingest_snapshot(uuid,text,text,text,text,text,date,integer,integer),
 public.waitly_connection_report(text,uuid,text) FROM PUBLIC;
COMMIT;
