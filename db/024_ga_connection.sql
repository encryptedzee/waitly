BEGIN;
CREATE TABLE IF NOT EXISTS public.waitly_ga_settings(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO public.waitly_ga_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.waitly_ga_oauth(
 owner_uid text PRIMARY KEY CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 property_id text NOT NULL CHECK(property_id~'^[1-9][0-9]{0,19}$'),
 state_hash text NOT NULL UNIQUE CHECK(state_hash~'^[a-f0-9]{64}$'),expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS public.waitly_ga_connections(
 owner_uid text PRIMARY KEY CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 property_id text NOT NULL CHECK(property_id~'^[1-9][0-9]{0,19}$'),
 status text NOT NULL CHECK(status IN ('exchanging','active','reconnect','revoked')),
 refresh_ciphertext text CHECK(char_length(refresh_ciphertext) BETWEEN 30 AND 4000),
 property_name text CHECK(char_length(property_name) BETWEEN 1 AND 100 AND property_name!~'[[:cntrl:]]'),
 time_zone text CHECK(char_length(time_zone) BETWEEN 1 AND 100 AND time_zone!~'[[:cntrl:]]'),
 lease_id uuid,lease_until timestamptz,last_attempt_at timestamptz,last_read_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((lease_id IS NULL)=(lease_until IS NULL)),
 CHECK((status='active')=(refresh_ciphertext IS NOT NULL AND property_name IS NOT NULL AND time_zone IS NOT NULL))
);
CREATE OR REPLACE FUNCTION public.waitly_ga_allowed(p_uid text) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE enabled_now boolean;
BEGIN
 SELECT enabled INTO enabled_now FROM waitly_ga_settings WHERE singleton FOR SHARE;
 IF enabled_now IS DISTINCT FROM true THEN RETURN false; END IF;
 RETURN waitly_connect_allowed(p_uid);
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_ga_start(p_uid text,p_property text,p_state text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF p_uid IS NULL OR p_property IS NULL OR p_property!~'^[1-9][0-9]{0,19}$' OR p_state IS NULL OR p_state!~'^[a-f0-9]{64}$' THEN RETURN 'invalid'; END IF;
 IF NOT waitly_ga_allowed(p_uid) THEN RETURN 'disabled'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-ga-owner:'||p_uid,0));
 IF EXISTS(SELECT 1 FROM waitly_ga_connections WHERE owner_uid=p_uid AND (status='active' OR lease_until>now())) THEN RETURN 'conflict'; END IF;
 INSERT INTO waitly_ga_oauth(owner_uid,property_id,state_hash,expires_at) VALUES(p_uid,p_property,p_state,now()+interval '10 minutes')
 ON CONFLICT(owner_uid) DO UPDATE SET property_id=EXCLUDED.property_id,state_hash=EXCLUDED.state_hash,expires_at=EXCLUDED.expires_at;
 RETURN 'started';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_ga_claim_oauth(p_uid text,p_state text,p_lease uuid) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE prop text; saved text;
BEGIN
 IF p_uid IS NULL OR p_state IS NULL OR p_lease IS NULL OR NOT waitly_ga_allowed(p_uid) THEN RETURN NULL; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-ga-owner:'||p_uid,0));
 DELETE FROM waitly_ga_oauth WHERE owner_uid=p_uid AND state_hash=p_state AND expires_at>now() RETURNING property_id INTO prop;
 IF NOT FOUND THEN RETURN NULL; END IF;
 INSERT INTO waitly_ga_connections(owner_uid,property_id,status,lease_id,lease_until)
 VALUES(p_uid,prop,'exchanging',p_lease,now()+interval '2 minutes')
 ON CONFLICT(owner_uid) DO UPDATE SET property_id=EXCLUDED.property_id,status='exchanging',refresh_ciphertext=NULL,property_name=NULL,time_zone=NULL,last_read_at=NULL,last_attempt_at=NULL,lease_id=EXCLUDED.lease_id,lease_until=EXCLUDED.lease_until
 WHERE waitly_ga_connections.status<>'active' AND (waitly_ga_connections.lease_until IS NULL OR waitly_ga_connections.lease_until<=now())
 RETURNING property_id INTO saved;
 RETURN saved;
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_ga_claim_report(p_uid text,p_lease uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE c waitly_ga_connections%ROWTYPE;
BEGIN
 IF p_lease IS NULL OR NOT waitly_ga_allowed(p_uid) THEN RETURN NULL; END IF;
 UPDATE waitly_ga_connections SET lease_id=p_lease,lease_until=now()+interval '2 minutes',last_attempt_at=now()
 WHERE owner_uid=p_uid AND status='active' AND (lease_until IS NULL OR lease_until<=now()) AND (last_attempt_at IS NULL OR last_attempt_at<=now()-interval '1 minute')
 RETURNING * INTO c;
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('propertyId',c.property_id,'cipher',c.refresh_ciphertext);
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_ga_save_grant(p_uid text,p_lease uuid,p_cipher text,p_name text,p_zone text,p_release boolean) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF p_lease IS NULL OR p_cipher IS NULL OR char_length(p_cipher) NOT BETWEEN 30 AND 4000 OR p_name IS NULL OR char_length(p_name) NOT BETWEEN 1 AND 100 OR p_name~'[[:cntrl:]]' OR p_zone IS NULL OR char_length(p_zone) NOT BETWEEN 1 AND 100 OR p_zone~'[[:cntrl:]]' OR p_release IS NULL OR NOT waitly_ga_allowed(p_uid) THEN RETURN false; END IF;
 UPDATE waitly_ga_connections SET status='active',refresh_ciphertext=p_cipher,property_name=p_name,time_zone=p_zone,
 lease_id=CASE WHEN p_release THEN NULL ELSE lease_id END,lease_until=CASE WHEN p_release THEN NULL ELSE lease_until END
 WHERE owner_uid=p_uid AND lease_id=p_lease AND lease_until>now() AND status IN ('exchanging','active');
 RETURN FOUND;
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_ga_finish(p_uid text,p_lease uuid,p_success boolean,p_reconnect boolean) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF p_lease IS NULL OR p_success IS NULL OR p_reconnect IS NULL OR (p_success AND p_reconnect) THEN RETURN false; END IF;
 IF p_success THEN
  IF NOT waitly_ga_allowed(p_uid) THEN RETURN false; END IF;
  UPDATE waitly_ga_connections SET last_read_at=now(),lease_id=NULL,lease_until=NULL WHERE owner_uid=p_uid AND status='active' AND lease_id=p_lease AND lease_until>now();
 ELSE
  UPDATE waitly_ga_connections SET status=CASE WHEN p_reconnect OR status='exchanging' THEN 'reconnect' ELSE status END,
  refresh_ciphertext=CASE WHEN p_reconnect OR status='exchanging' THEN NULL ELSE refresh_ciphertext END,
  lease_id=NULL,lease_until=NULL WHERE owner_uid=p_uid AND lease_id=p_lease AND lease_until>now();
 END IF;
 RETURN FOUND;
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_ga_disconnect(p_uid text) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE changed boolean;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-ga-owner:'||p_uid,0));
 DELETE FROM waitly_ga_oauth WHERE owner_uid=p_uid;
 changed:=FOUND;
 UPDATE waitly_ga_connections SET status='revoked',refresh_ciphertext=NULL,property_name=NULL,time_zone=NULL,lease_id=NULL,lease_until=NULL,last_read_at=NULL
 WHERE owner_uid=p_uid AND status<>'revoked';
 RETURN FOUND OR changed;
END; $$;
REVOKE ALL ON TABLE public.waitly_ga_settings,public.waitly_ga_oauth,public.waitly_ga_connections FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waitly_ga_allowed(text),public.waitly_ga_start(text,text,text),public.waitly_ga_claim_oauth(text,text,uuid),public.waitly_ga_claim_report(text,uuid),public.waitly_ga_save_grant(text,uuid,text,text,text,boolean),public.waitly_ga_finish(text,uuid,boolean,boolean),public.waitly_ga_disconnect(text) FROM PUBLIC;
COMMIT;
