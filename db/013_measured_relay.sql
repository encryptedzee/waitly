BEGIN;
-- statement
ALTER TABLE waitly_surveys ADD COLUMN IF NOT EXISTS outreach_enabled boolean NOT NULL DEFAULT false;
-- statement
CREATE TABLE IF NOT EXISTS waitly_relay_visits (
 outcome_id uuid NOT NULL REFERENCES waitly_surveys(outcome_id) ON DELETE CASCADE,
 browser_hash char(64) NOT NULL CHECK (browser_hash ~ '^[a-f0-9]{64}$'),
 referral_id uuid, source_id uuid,
 visited_at timestamptz NOT NULL DEFAULT now(), passed boolean NOT NULL DEFAULT false,
 PRIMARY KEY(outcome_id,browser_hash), UNIQUE(outcome_id,referral_id),
 FOREIGN KEY(outcome_id,source_id) REFERENCES waitly_relay_visits(outcome_id,referral_id),
 CHECK(source_id IS NULL OR source_id IS DISTINCT FROM referral_id)
);
-- statement
CREATE INDEX IF NOT EXISTS waitly_relay_source_idx ON waitly_relay_visits(outcome_id,source_id) WHERE source_id IS NOT NULL;
-- statement
CREATE OR REPLACE FUNCTION waitly_set_relay(p_id uuid,p_uid text,p_enabled boolean) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE o waitly_outcomes%ROWTYPE;
BEGIN
 SELECT * INTO o FROM waitly_outcomes WHERE id=p_id AND owner_uid=p_uid AND completion_rule='single' FOR UPDATE;
 IF NOT FOUND OR p_enabled IS NULL THEN RETURN false; END IF;
 IF p_enabled AND (o.status NOT IN ('pending','in_progress') OR o.deadline<=clock_timestamp()) THEN RETURN false; END IF;
 UPDATE waitly_surveys SET relay=p_enabled,outreach_enabled=p_enabled WHERE outcome_id=o.id AND (NOT p_enabled OR closed_at IS NULL);
 RETURN FOUND;
END; $$;
-- statement
CREATE OR REPLACE FUNCTION waitly_record_relay(p_link_hash text,p_browser_hash text,p_source uuid,p_action text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE o waitly_outcomes%ROWTYPE; v waitly_relay_visits%ROWTYPE; src uuid;
BEGIN
 IF p_link_hash IS NULL OR p_link_hash !~ '^[a-f0-9]{64}$' OR p_browser_hash IS NULL OR p_browser_hash !~ '^[a-f0-9]{64}$' OR p_action IS NULL OR p_action NOT IN ('visit','share','pass','reset') THEN RETURN jsonb_build_object('status','unavailable'); END IF;
 SELECT * INTO o FROM waitly_outcomes WHERE guest_hash=p_link_hash AND owner_uid IS NOT NULL AND completion_rule='single' FOR UPDATE;
 IF NOT FOUND OR o.status NOT IN ('pending','in_progress') OR o.deadline<=clock_timestamp() THEN RETURN jsonb_build_object('status','unavailable'); END IF;
 IF NOT EXISTS(SELECT 1 FROM waitly_surveys WHERE outcome_id=o.id AND relay AND outreach_enabled AND closed_at IS NULL) THEN RETURN jsonb_build_object('status','unavailable'); END IF;
 SELECT * INTO v FROM waitly_relay_visits WHERE outcome_id=o.id AND browser_hash=p_browser_hash;
 IF NOT FOUND THEN
  IF (SELECT count(*) FROM waitly_relay_visits WHERE outcome_id=o.id)>=5000 THEN RETURN jsonb_build_object('status','limit'); END IF;
  SELECT referral_id INTO src FROM waitly_relay_visits WHERE outcome_id=o.id AND referral_id=p_source AND browser_hash<>p_browser_hash;
  INSERT INTO waitly_relay_visits(outcome_id,browser_hash,source_id) VALUES(o.id,p_browser_hash,src) RETURNING * INTO v;
 END IF;
 IF p_action='share' AND v.referral_id IS NULL THEN
  UPDATE waitly_relay_visits SET referral_id=gen_random_uuid() WHERE outcome_id=o.id AND browser_hash=p_browser_hash RETURNING * INTO v;
 ELSIF p_action IN ('pass','reset') THEN
  UPDATE waitly_relay_visits SET passed=(p_action='pass') WHERE outcome_id=o.id AND browser_hash=p_browser_hash RETURNING * INTO v;
 END IF;
 RETURN jsonb_build_object('status','ok','code',v.referral_id,'passed',v.passed);
END; $$;
COMMIT;
