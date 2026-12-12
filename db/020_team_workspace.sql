BEGIN;
CREATE TABLE IF NOT EXISTS public.waitly_team_settings(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO public.waitly_team_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.waitly_teams(
 id uuid PRIMARY KEY, owner_uid text NOT NULL UNIQUE CHECK(owner_uid LIKE 'neon:%' AND char_length(owner_uid) BETWEEN 6 AND 125),
 name text NOT NULL CHECK(char_length(name) BETWEEN 1 AND 120 AND name=btrim(name)),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS public.waitly_team_members(
 team_id uuid NOT NULL REFERENCES public.waitly_teams(id),uid text NOT NULL CHECK(uid LIKE 'neon:%' AND char_length(uid) BETWEEN 6 AND 125),
 display_name text NOT NULL CHECK(char_length(display_name) BETWEEN 1 AND 120 AND display_name=btrim(display_name)),
 role text NOT NULL CHECK(role IN ('owner','admin','member','viewer')), joined_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(team_id,uid));
CREATE UNIQUE INDEX IF NOT EXISTS waitly_team_one_owner ON public.waitly_team_members(team_id) WHERE role='owner';
CREATE TABLE IF NOT EXISTS public.waitly_team_invites(
 id uuid PRIMARY KEY,team_id uuid NOT NULL REFERENCES public.waitly_teams(id),
 token_hash text NOT NULL UNIQUE CHECK(token_hash~'^[a-f0-9]{64}$'),
 email_hash text NOT NULL CHECK(email_hash~'^[a-f0-9]{64}$'),
 role text NOT NULL CHECK(role IN ('admin','member','viewer')),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '48 hours',
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','revoked')),
 created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS waitly_team_invites_team ON public.waitly_team_invites(team_id);
CREATE TABLE IF NOT EXISTS public.waitly_team_tasks(
 id uuid PRIMARY KEY,team_id uuid NOT NULL REFERENCES public.waitly_teams(id),
 title text NOT NULL CHECK(char_length(title) BETWEEN 1 AND 120 AND title=btrim(title)),
 assignee_uid text NOT NULL,created_by text NOT NULL,
 due_date date NOT NULL,status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','completed','cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS waitly_team_tasks_team ON public.waitly_team_tasks(team_id,created_at DESC);
-- Serialize team mutations under the team row and recheck the owner's subscription.
CREATE OR REPLACE FUNCTION public.waitly_team_allowed(p_owner text) RETURNS boolean
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE enabled_now boolean; paid boolean; s waitly_account_subscriptions%ROWTYPE;
BEGIN
 SELECT enabled INTO enabled_now FROM waitly_team_settings WHERE singleton FOR SHARE;
 IF enabled_now IS DISTINCT FROM true THEN RETURN false; END IF;
 SELECT paid_entitlements_enabled INTO paid FROM waitly_commercial_settings WHERE singleton FOR SHARE;
 IF paid IS DISTINCT FROM true THEN RETURN false; END IF;
 SELECT * INTO s FROM waitly_account_subscriptions WHERE owner_uid=p_owner FOR SHARE;
 RETURN FOUND AND s.plan='business' AND s.status='active' AND s.valid_from<=now() AND s.expires_at>now() AND s.verified_at<=now() AND length(trim(s.billing_reference))>0;
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_create_team(p_uid text,p_id uuid,p_name text,p_display text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT waitly_team_allowed(p_uid) THEN RETURN 'disabled'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-team-owner:'||p_uid,0));
 IF EXISTS(SELECT 1 FROM waitly_teams WHERE owner_uid=p_uid) THEN RETURN 'conflict'; END IF;
 INSERT INTO waitly_teams(id,owner_uid,name) VALUES(p_id,p_uid,p_name);
 INSERT INTO waitly_team_members(team_id,uid,display_name,role) VALUES(p_id,p_uid,p_display,'owner');
 RETURN 'created';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_team_mutate(p_uid text,p_team uuid,p_action text,p_data jsonb) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE t waitly_teams%ROWTYPE; r text; target text; task waitly_team_tasks%ROWTYPE; i uuid; next_status text;
BEGIN
 SELECT * INTO t FROM waitly_teams WHERE id=p_team FOR UPDATE;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 SELECT role INTO r FROM waitly_team_members WHERE team_id=p_team AND uid=p_uid;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 -- Owner may revoke access even after expiration; other mutations need paid access.
 IF p_action='remove' AND r='owner' THEN
  target:=p_data->>'uid';
  IF target=t.owner_uid THEN RETURN 'forbidden'; END IF;
  DELETE FROM waitly_team_members WHERE team_id=p_team AND uid=target;
  RETURN CASE WHEN FOUND THEN 'saved' ELSE 'not_found' END;
 END IF;
 IF p_action='revoke_invite' AND r='owner' THEN
  UPDATE waitly_team_invites SET status='revoked' WHERE team_id=p_team AND id=(p_data->>'id')::uuid AND status='pending';
  RETURN CASE WHEN FOUND THEN 'saved' ELSE 'not_found' END;
 END IF;
 IF NOT waitly_team_allowed(t.owner_uid) THEN RETURN 'disabled'; END IF;
 IF p_action='invite' THEN
  IF r<>'owner' THEN RETURN 'forbidden'; END IF;
  IF (SELECT count(*) FROM waitly_team_members WHERE team_id=p_team)>=20 OR
     (SELECT count(*) FROM waitly_team_invites WHERE team_id=p_team)>=100 OR
     (SELECT count(*) FROM waitly_team_invites WHERE team_id=p_team AND status='pending' AND expires_at>now())>=20 THEN RETURN 'limit'; END IF;
  INSERT INTO waitly_team_invites(id,team_id,token_hash,email_hash,role)
   VALUES((p_data->>'id')::uuid,p_team,p_data->>'tokenHash',p_data->>'emailHash',p_data->>'role');
  RETURN 'saved';
 ELSIF p_action='task' THEN
  IF r NOT IN ('owner','admin') THEN RETURN 'forbidden'; END IF;
  target:=p_data->>'assignee';
  IF NOT EXISTS(SELECT 1 FROM waitly_team_members WHERE team_id=p_team AND uid=target AND role<>'viewer') THEN RETURN 'invalid'; END IF;
  IF (SELECT count(*) FROM waitly_team_tasks WHERE team_id=p_team)>=500 THEN RETURN 'limit'; END IF;
  INSERT INTO waitly_team_tasks(id,team_id,title,assignee_uid,created_by,due_date)
   VALUES((p_data->>'id')::uuid,p_team,p_data->>'title',target,p_uid,(p_data->>'dueDate')::date);
  RETURN 'saved';
 ELSIF p_action='status' THEN
  SELECT * INTO task FROM waitly_team_tasks WHERE team_id=p_team AND id=(p_data->>'id')::uuid FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF r NOT IN ('owner','admin') AND NOT(r='member' AND task.assignee_uid=p_uid) THEN RETURN 'forbidden'; END IF;
  next_status:=p_data->>'status';
  IF task.status IN ('completed','cancelled') OR next_status NOT IN ('in_progress','completed','cancelled') OR
    (next_status='cancelled' AND r NOT IN ('owner','admin')) THEN RETURN 'conflict'; END IF;
  UPDATE waitly_team_tasks SET status=next_status,updated_at=now() WHERE team_id=p_team AND id=task.id;
  RETURN 'saved';
 END IF;
 RETURN 'invalid';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_accept_team(p_uid text,p_email_hash text,p_token_hash text,p_display text) RETURNS text
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE inv waitly_team_invites%ROWTYPE; t waitly_teams%ROWTYPE;
BEGIN
 SELECT * INTO inv FROM waitly_team_invites WHERE token_hash=p_token_hash;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 SELECT * INTO t FROM waitly_teams WHERE id=inv.team_id FOR UPDATE;
 IF NOT FOUND OR NOT waitly_team_allowed(t.owner_uid) THEN RETURN 'disabled'; END IF;
 SELECT * INTO inv FROM waitly_team_invites WHERE id=inv.id FOR UPDATE;
 IF NOT FOUND OR inv.status<>'pending' OR inv.expires_at<=now() OR inv.email_hash IS DISTINCT FROM p_email_hash THEN RETURN 'not_found'; END IF;
 IF EXISTS(SELECT 1 FROM waitly_team_members WHERE team_id=t.id AND uid=p_uid) THEN RETURN 'conflict'; END IF;
 IF (SELECT count(*) FROM waitly_team_members WHERE team_id=t.id)>=20 THEN RETURN 'limit'; END IF;
 -- Limit cross-team memberships as well; serialize acceptance for this identity.
 PERFORM pg_advisory_xact_lock(hashtextextended('waitly-team-join:'||p_uid,0));
 IF (SELECT count(*) FROM waitly_team_members WHERE uid=p_uid)>=10 THEN RETURN 'limit'; END IF;
 INSERT INTO waitly_team_members(team_id,uid,display_name,role) VALUES(t.id,p_uid,p_display,inv.role);
 UPDATE waitly_team_invites SET status='accepted' WHERE id=inv.id;
 RETURN 'saved';
END; $$;
CREATE OR REPLACE FUNCTION public.waitly_team_detail(p_uid text,p_team uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE t waitly_teams%ROWTYPE; r text; active boolean; members jsonb; tasks jsonb; invites jsonb;
BEGIN
 SELECT * INTO t FROM waitly_teams WHERE id=p_team FOR SHARE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT role INTO r FROM waitly_team_members WHERE team_id=p_team AND uid=p_uid;
 IF NOT FOUND THEN RETURN NULL; END IF;
 active:=waitly_team_allowed(t.owner_uid);
 IF NOT active AND r<>'owner' THEN RETURN NULL; END IF;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('uid',uid,'name',display_name,'role',role) ORDER BY joined_at),'[]') INTO members FROM waitly_team_members WHERE team_id=p_team;
 IF active THEN
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id,'title',title,'status',status,'assignee',assignee_uid,'dueDate',due_date) ORDER BY created_at DESC),'[]') INTO tasks FROM waitly_team_tasks WHERE team_id=p_team;
 ELSE tasks:='[]'; END IF;
 IF r='owner' THEN
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id,'role',role,'status',status,'expiresAt',expires_at) ORDER BY created_at DESC),'[]') INTO invites FROM waitly_team_invites WHERE team_id=p_team;
 ELSE invites:='[]'; END IF;
 RETURN jsonb_build_object('id',t.id,'name',t.name,'role',r,'uid',p_uid,'active',active,'members',members,'tasks',tasks,'invites',invites);
END; $$;
REVOKE ALL ON TABLE public.waitly_team_settings,public.waitly_teams,public.waitly_team_members,public.waitly_team_invites,public.waitly_team_tasks FROM PUBLIC;
REVOKE ALL ON FUNCTION public.waitly_team_allowed(text),public.waitly_create_team(text,uuid,text,text),public.waitly_team_mutate(text,uuid,text,jsonb),public.waitly_accept_team(text,text,text,text),public.waitly_team_detail(text,uuid) FROM PUBLIC;
COMMIT;
