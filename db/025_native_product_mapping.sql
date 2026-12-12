BEGIN;
-- A mapping is tied to the exact authorization generation, not just an ID
-- which might be reused after disconnecting or reconnecting.
ALTER TABLE public.waitly_shopify_stores ADD COLUMN IF NOT EXISTS authorization_id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE public.waitly_ga_connections ADD COLUMN IF NOT EXISTS authorization_id uuid NOT NULL DEFAULT gen_random_uuid();
CREATE OR REPLACE FUNCTION public.waitly_native_authorization_epoch() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.status='active' AND OLD.status IS DISTINCT FROM 'active' THEN NEW.authorization_id:=gen_random_uuid(); END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER waitly_shopify_authorization_epoch BEFORE UPDATE OF status ON public.waitly_shopify_stores FOR EACH ROW EXECUTE FUNCTION public.waitly_native_authorization_epoch();
CREATE TRIGGER waitly_ga_authorization_epoch BEFORE UPDATE OF status ON public.waitly_ga_connections FOR EACH ROW EXECUTE FUNCTION public.waitly_native_authorization_epoch();
CREATE TABLE IF NOT EXISTS public.waitly_mapping_settings(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO public.waitly_mapping_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.waitly_product_mappings(
 id uuid PRIMARY KEY,
 owner_uid text NOT NULL CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 shop text NOT NULL,
 property_id text NOT NULL CHECK(property_id~'^[1-9][0-9]{0,19}$'),
 shop_authorization uuid NOT NULL,ga_authorization uuid NOT NULL,
 product_id text NOT NULL CHECK(product_id~'^gid://shopify/Product/[1-9][0-9]{0,24}$'),
 item_id text NOT NULL CHECK(char_length(item_id) BETWEEN 1 AND 100 AND item_id=btrim(item_id) AND item_id!~'[[:cntrl:]]' AND item_id NOT IN ('(not set)','(other)')),
 confirmed_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(owner_uid,product_id),UNIQUE(owner_uid,item_id)
);
CREATE OR REPLACE FUNCTION public.waitly_mapping_allowed(p_uid text) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE e boolean;
BEGIN
 SELECT enabled INTO e FROM waitly_mapping_settings WHERE singleton FOR SHARE;
 IF e IS DISTINCT FROM true THEN RETURN false; END IF;
 IF NOT waitly_shopify_allowed(p_uid) THEN RETURN false; END IF;
 RETURN waitly_ga_allowed(p_uid);
END; $$;
-- Same lock order in create/claim/finish; provider rotation cannot change
-- ownership or epoch within a completed mapping transaction.
CREATE OR REPLACE FUNCTION public.waitly_mapping_context(p_uid text) RETURNS jsonb
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE s waitly_shopify_stores%ROWTYPE; g waitly_ga_connections%ROWTYPE;
BEGIN
 IF NOT waitly_mapping_allowed(p_uid) THEN RETURN NULL; END IF;
 SELECT * INTO s FROM waitly_shopify_stores WHERE owner_uid=p_uid AND status='active' AND last_read_at>=now()-interval '7 days' FOR SHARE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO g FROM waitly_ga_connections WHERE owner_uid=p_uid AND status='active' FOR SHARE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('shop',s.shop,'propertyId',g.property_id,'propertyName',g.property_name,'shopAuthorization',s.authorization_id,'gaAuthorization',g.authorization_id,'catalog',s.catalog,'catalogReadAt',s.last_read_at,'hasMore',s.has_more);
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_mapping_resolve(p_uid text,p_id uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE m waitly_product_mappings%ROWTYPE; ctx jsonb; product jsonb;
BEGIN
 SELECT * INTO m FROM waitly_product_mappings WHERE owner_uid=p_uid AND id=p_id FOR SHARE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 ctx:=waitly_mapping_context(p_uid);
 IF ctx IS NULL OR ctx->>'shop' IS DISTINCT FROM m.shop OR ctx->>'propertyId' IS DISTINCT FROM m.property_id OR ctx->>'shopAuthorization' IS DISTINCT FROM m.shop_authorization::text OR ctx->>'gaAuthorization' IS DISTINCT FROM m.ga_authorization::text THEN RETURN NULL; END IF;
 SELECT v INTO product FROM jsonb_array_elements(ctx->'catalog') v WHERE v->>'id'=m.product_id AND v->>'status'='ACTIVE' LIMIT 1;
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('id',m.id,'shop',m.shop,'propertyId',m.property_id,'productId',m.product_id,'productTitle',product->>'title','itemId',m.item_id,'confirmedAt',m.confirmed_at,'catalogReadAt',ctx->'catalogReadAt');
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_mapping_create(p_uid text,p_id uuid,p_product text,p_item text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE ctx jsonb;
BEGIN
 IF p_uid IS NULL OR p_id IS NULL OR p_product IS NULL OR p_product!~'^gid://shopify/Product/[1-9][0-9]{0,24}$' OR p_item IS NULL OR char_length(p_item) NOT BETWEEN 1 AND 100 OR p_item<>btrim(p_item) OR p_item~'[[:cntrl:]]' OR p_item IN ('(not set)','(other)') THEN RETURN 'invalid'; END IF;
 IF NOT waitly_mapping_allowed(p_uid) THEN RETURN 'disabled'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-mapping:'||p_uid,0));
 ctx:=waitly_mapping_context(p_uid);
 IF ctx IS NULL THEN RETURN 'unavailable'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(ctx->'catalog') v WHERE v->>'id'=p_product AND v->>'status'='ACTIVE') THEN RETURN 'unavailable'; END IF;
 IF (SELECT count(*) FROM waitly_product_mappings WHERE owner_uid=p_uid)>=20 THEN RETURN 'limit'; END IF;
 INSERT INTO waitly_product_mappings(id,owner_uid,shop,property_id,shop_authorization,ga_authorization,product_id,item_id)
 VALUES(p_id,p_uid,ctx->>'shop',ctx->>'propertyId',(ctx->>'shopAuthorization')::uuid,(ctx->>'gaAuthorization')::uuid,p_product,p_item)
 ON CONFLICT DO NOTHING;
 RETURN CASE WHEN FOUND THEN 'saved' ELSE 'conflict' END;
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_mapping_remove(p_uid text,p_id uuid) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-mapping:'||p_uid,0));
 DELETE FROM waitly_product_mappings WHERE owner_uid=p_uid AND id=p_id;
 RETURN FOUND;
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_mapping_list(p_uid text,p_include_catalog boolean) RETURNS jsonb
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE ctx jsonb; mappings jsonb;
BEGIN
 IF p_include_catalog IS TRUE AND waitly_mapping_allowed(p_uid) THEN ctx:=waitly_mapping_context(p_uid); END IF;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('id',m.id,'productId',m.product_id,'itemId',m.item_id,'shop',m.shop,'propertyId',m.property_id,'confirmedAt',m.confirmed_at,
 'available',COALESCE(ctx->>'shopAuthorization'=m.shop_authorization::text AND ctx->>'gaAuthorization'=m.ga_authorization::text AND ctx->>'shop'=m.shop AND ctx->>'propertyId'=m.property_id AND EXISTS(SELECT 1 FROM jsonb_array_elements(ctx->'catalog') v WHERE v->>'id'=m.product_id AND v->>'status'='ACTIVE'),false)) ORDER BY m.confirmed_at DESC,m.id),'[]'::jsonb)
 INTO mappings FROM waitly_product_mappings m WHERE m.owner_uid=p_uid;
 -- Only the server-side context uses authorization IDs; never expose them.
 RETURN jsonb_build_object('mappings',mappings,'context',CASE WHEN ctx IS NULL THEN NULL ELSE ctx-'shopAuthorization'-'gaAuthorization' END);
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_mapping_claim_report(p_uid text,p_id uuid,p_lease uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE m jsonb; c jsonb;
BEGIN
 IF p_lease IS NULL OR NOT waitly_mapping_allowed(p_uid) THEN RETURN NULL; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-mapping:'||p_uid,0));
 m:=waitly_mapping_resolve(p_uid,p_id);
 IF m IS NULL THEN RETURN NULL; END IF;
 c:=waitly_ga_claim_report(p_uid,p_lease);
 IF c IS NULL THEN RETURN NULL; END IF;
 IF c->>'propertyId' IS DISTINCT FROM m->>'propertyId' THEN RAISE EXCEPTION 'Mapping property changed'; END IF;
 RETURN jsonb_build_object('mapping',m,'claim',c);
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_mapping_finish_report(p_uid text,p_id uuid,p_lease uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE m jsonb;
BEGIN
 IF p_lease IS NULL OR NOT waitly_mapping_allowed(p_uid) THEN RETURN NULL; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-mapping:'||p_uid,0));
 m:=waitly_mapping_resolve(p_uid,p_id);
 IF m IS NULL OR NOT waitly_ga_finish(p_uid,p_lease,true,false) THEN RETURN NULL; END IF;
 RETURN m;
END; $$;
REVOKE ALL ON TABLE public.waitly_mapping_settings,public.waitly_product_mappings FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waitly_native_authorization_epoch(),public.waitly_mapping_allowed(text),public.waitly_mapping_context(text),public.waitly_mapping_resolve(text,uuid),public.waitly_mapping_create(text,uuid,text,text),public.waitly_mapping_remove(text,uuid),public.waitly_mapping_list(text,boolean),public.waitly_mapping_claim_report(text,uuid,uuid),public.waitly_mapping_finish_report(text,uuid,uuid) FROM PUBLIC;
COMMIT;
