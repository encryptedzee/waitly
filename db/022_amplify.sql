BEGIN;
-- Independent of billing migration 021. Extends existing opt-in Relay only.
CREATE TABLE IF NOT EXISTS public.waitly_amplify_channels(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 outcome_id uuid NOT NULL REFERENCES public.waitly_surveys(outcome_id) ON DELETE CASCADE,
 label text NOT NULL CHECK(char_length(label) BETWEEN 1 AND 80 AND label=btrim(label) AND label!~'[[:cntrl:]]'),
 kind text NOT NULL CHECK(kind IN ('whatsapp','email','telegram','sms','instagram','facebook','website','other')),
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 disabled_at timestamptz,
 UNIQUE(outcome_id,id),
 CHECK(active=(disabled_at IS NULL))
);
ALTER TABLE public.waitly_relay_visits ADD COLUMN IF NOT EXISTS channel_id uuid;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='waitly_relay_channel_fk' AND conrelid='public.waitly_relay_visits'::regclass) THEN
 ALTER TABLE public.waitly_relay_visits ADD CONSTRAINT waitly_relay_channel_fk FOREIGN KEY(outcome_id,channel_id) REFERENCES public.waitly_amplify_channels(outcome_id,id) ON DELETE CASCADE;
 END IF;
END $$;
CREATE INDEX IF NOT EXISTS waitly_relay_channel_idx ON public.waitly_relay_visits(outcome_id,channel_id);
CREATE INDEX IF NOT EXISTS waitly_amplify_channels_outcome ON public.waitly_amplify_channels(outcome_id,created_at);
CREATE OR REPLACE FUNCTION waitly_record_relay(p_link_hash text,p_browser_hash text,p_source uuid,p_action text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE o waitly_outcomes%ROWTYPE; v waitly_relay_visits%ROWTYPE; src uuid; channel uuid;
BEGIN
 IF p_link_hash IS NULL OR p_link_hash !~ '^[a-f0-9]{64}$' OR p_browser_hash IS NULL OR p_browser_hash !~ '^[a-f0-9]{64}$' OR p_action IS NULL OR p_action NOT IN ('visit','share','pass','reset') THEN RETURN jsonb_build_object('status','unavailable'); END IF;
 SELECT * INTO o FROM waitly_outcomes WHERE guest_hash=p_link_hash AND owner_uid IS NOT NULL AND completion_rule='single' FOR UPDATE;
 IF NOT FOUND OR o.status NOT IN ('pending','in_progress') OR o.deadline<=clock_timestamp() THEN RETURN jsonb_build_object('status','unavailable'); END IF;
 IF NOT EXISTS(SELECT 1 FROM waitly_surveys WHERE outcome_id=o.id AND relay AND outreach_enabled AND closed_at IS NULL) THEN RETURN jsonb_build_object('status','unavailable'); END IF;
 SELECT * INTO v FROM waitly_relay_visits WHERE outcome_id=o.id AND browser_hash=p_browser_hash;
 IF NOT FOUND THEN
  IF (SELECT count(*) FROM waitly_relay_visits WHERE outcome_id=o.id)>=5000 THEN RETURN jsonb_build_object('status','limit'); END IF;
  SELECT referral_id INTO src FROM waitly_relay_visits WHERE outcome_id=o.id AND referral_id=p_source AND browser_hash<>p_browser_hash;
  -- A source code may name a real prior Relay browser or an owner-created
  -- channel. Never create a synthetic visit to represent a channel.
  IF src IS NOT NULL THEN
   SELECT c.id INTO channel FROM waitly_relay_visits parent JOIN waitly_amplify_channels c ON c.outcome_id=parent.outcome_id AND c.id=parent.channel_id
   WHERE parent.outcome_id=o.id AND parent.referral_id=src AND c.active;
  ELSE
   SELECT c.id INTO channel FROM waitly_amplify_channels c WHERE c.outcome_id=o.id AND c.id=p_source AND c.active;
  END IF;
  INSERT INTO waitly_relay_visits(outcome_id,browser_hash,source_id,channel_id) VALUES(o.id,p_browser_hash,src,channel) RETURNING * INTO v;
 END IF;
 IF p_action='share' AND v.referral_id IS NULL THEN
  UPDATE waitly_relay_visits SET referral_id=gen_random_uuid() WHERE outcome_id=o.id AND browser_hash=p_browser_hash RETURNING * INTO v;
 ELSIF p_action IN ('pass','reset') THEN
  UPDATE waitly_relay_visits SET passed=(p_action='pass') WHERE outcome_id=o.id AND browser_hash=p_browser_hash RETURNING * INTO v;
 END IF;
 RETURN jsonb_build_object('status','ok','code',v.referral_id,'passed',v.passed);
END; $$;
-- Outcome-row locking matches Relay, closure and submission. No paid
-- feature gates are changed; this is bounded manual outreach in the pilot.
CREATE OR REPLACE FUNCTION public.waitly_amplify_change(p_uid text,p_outcome uuid,p_action text,p_id uuid,p_label text,p_kind text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE o waitly_outcomes%ROWTYPE;
BEGIN
 IF p_uid IS NULL OR p_id IS NULL OR p_action IS NULL OR p_action NOT IN ('create','disable') THEN RETURN 'invalid'; END IF;
 SELECT * INTO o FROM waitly_outcomes WHERE id=p_outcome AND owner_uid=p_uid AND completion_rule='single' AND mode='request' FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM waitly_surveys WHERE outcome_id=o.id) THEN RETURN 'not_found'; END IF;
 IF p_action='disable' THEN
  UPDATE waitly_amplify_channels SET active=false,disabled_at=now() WHERE outcome_id=o.id AND id=p_id AND active;
  RETURN CASE WHEN FOUND THEN 'saved' ELSE 'not_found' END;
 END IF;
 IF p_label IS NULL OR char_length(p_label) NOT BETWEEN 1 AND 80 OR p_label<>btrim(p_label) OR p_label~'[[:cntrl:]]'
 OR p_kind IS NULL OR p_kind NOT IN ('whatsapp','email','telegram','sms','instagram','facebook','website','other') THEN RETURN 'invalid'; END IF;
 IF o.status NOT IN ('pending','in_progress') OR o.deadline<=clock_timestamp() OR NOT EXISTS(SELECT 1 FROM waitly_surveys WHERE outcome_id=o.id AND relay AND outreach_enabled AND closed_at IS NULL) THEN RETURN 'closed'; END IF;
 IF (SELECT count(*) FROM waitly_amplify_channels WHERE outcome_id=o.id)>=12 THEN RETURN 'limit'; END IF;
 INSERT INTO waitly_amplify_channels(id,outcome_id,label,kind) VALUES(p_id,o.id,p_label,p_kind);
 RETURN 'saved';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_amplify_list(p_uid text) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC,q.id),'[]'::jsonb)
 FROM (SELECT o.id,o.title,o.created_at,o.deadline,s.target,
  s.relay AND s.outreach_enabled AND s.closed_at IS NULL AND o.status IN ('pending','in_progress') AND o.deadline>now() AS "trackingOpen"
  FROM waitly_outcomes o JOIN waitly_surveys s ON s.outcome_id=o.id
  WHERE o.owner_uid=p_uid AND o.completion_rule='single' AND o.mode='request'
  AND (s.outreach_enabled OR EXISTS(SELECT 1 FROM waitly_relay_visits v WHERE v.outcome_id=o.id) OR EXISTS(SELECT 1 FROM waitly_amplify_channels c WHERE c.outcome_id=o.id))
  ORDER BY o.created_at DESC,o.id LIMIT 100) q;
$$;
CREATE OR REPLACE FUNCTION public.waitly_amplify_report(p_uid text,p_outcome uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=public,pg_temp AS $$
DECLARE o waitly_outcomes%ROWTYPE; s waitly_surveys%ROWTYPE; totals jsonb; channels jsonb; daily jsonb; today date:=(now() AT TIME ZONE 'UTC')::date;
BEGIN
 SELECT * INTO o FROM waitly_outcomes WHERE id=p_outcome AND owner_uid=p_uid AND mode='request' AND completion_rule='single';
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO s FROM waitly_surveys WHERE outcome_id=o.id;
 IF NOT FOUND OR NOT(s.outreach_enabled OR EXISTS(SELECT 1 FROM waitly_relay_visits WHERE outcome_id=o.id) OR EXISTS(SELECT 1 FROM waitly_amplify_channels WHERE outcome_id=o.id)) THEN RETURN NULL; END IF;
 SELECT jsonb_build_object('visits',count(*),'measuredResponses',count(r.id),'responses',(SELECT count(*) FROM waitly_survey_responses WHERE outcome_id=o.id),
  'referred',count(*) FILTER(WHERE v.source_id IS NOT NULL),'prepared',count(*) FILTER(WHERE v.referral_id IS NOT NULL),'passed',count(*) FILTER(WHERE v.passed),
  'unattributedVisits',count(*) FILTER(WHERE v.channel_id IS NULL),'unattributedMeasuredResponses',count(r.id) FILTER(WHERE v.channel_id IS NULL))
 INTO totals FROM waitly_relay_visits v LEFT JOIN waitly_survey_responses r ON r.outcome_id=v.outcome_id AND r.response_hash=v.browser_hash AND r.member_id IS NULL WHERE v.outcome_id=o.id;
 SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.created_at,q.id),'[]'::jsonb) INTO channels
 FROM (SELECT c.id,c.label,c.kind,c.active,c.created_at,count(v.browser_hash) AS visits,count(r.id) AS "measuredResponses",
 count(v.browser_hash) FILTER(WHERE v.source_id IS NOT NULL) AS referred,count(v.browser_hash) FILTER(WHERE v.passed) AS passed
 FROM waitly_amplify_channels c LEFT JOIN waitly_relay_visits v ON v.outcome_id=c.outcome_id AND v.channel_id=c.id
 LEFT JOIN waitly_survey_responses r ON r.outcome_id=v.outcome_id AND r.response_hash=v.browser_hash AND r.member_id IS NULL
 WHERE c.outcome_id=o.id GROUP BY c.id,c.label,c.kind,c.active,c.created_at) q;
 SELECT jsonb_agg(jsonb_build_object('date',d,'visits',(SELECT count(*) FROM waitly_relay_visits v WHERE v.outcome_id=o.id AND v.visited_at>=d::timestamp AT TIME ZONE 'UTC' AND v.visited_at<(d+1)::timestamp AT TIME ZONE 'UTC'),
 'responses',(SELECT count(*) FROM waitly_survey_responses r WHERE r.outcome_id=o.id AND r.created_at>=d::timestamp AT TIME ZONE 'UTC' AND r.created_at<(d+1)::timestamp AT TIME ZONE 'UTC')) ORDER BY d)
 INTO daily FROM (SELECT today-i AS d FROM generate_series(0,13) n(i)) days;
 RETURN jsonb_build_object('id',o.id,'title',o.title,'target',s.target,'trackingOpen',s.relay AND s.outreach_enabled AND s.closed_at IS NULL AND o.status IN ('pending','in_progress') AND o.deadline>now(),'totals',totals,'channels',channels,'daily',daily);
END; $$;
REVOKE ALL ON TABLE public.waitly_amplify_channels FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waitly_amplify_change(text,uuid,text,uuid,text,text),public.waitly_amplify_list(text),public.waitly_amplify_report(text,uuid) FROM PUBLIC;
COMMIT;
