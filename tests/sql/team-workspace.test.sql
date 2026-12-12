\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.team_assert(ok boolean,msg text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Team assertion: %',msg; END IF; END $$;
BEGIN;
DO $$
DECLARE u text:='neon:team-owner'; m text:='neon:team-member'; v text:='neon:team-viewer'; x text:='neon:team-outsider'; tid uuid:=gen_random_uuid(); iid uuid:=gen_random_uuid(); vid uuid:=gen_random_uuid(); taskid uuid:=gen_random_uuid(); h text:=repeat('a',64); eh text:=repeat('b',64); vh text:=repeat('c',64); d jsonb;
BEGIN
 INSERT INTO waitly_account_subscriptions(owner_uid,plan,status,valid_from,expires_at,verified_at,billing_reference) VALUES(u,'business','active',now()-interval '1 day',now()+interval '20 days',now()-interval '1 day','team-synthetic');
 UPDATE waitly_commercial_settings SET paid_entitlements_enabled=true;
 PERFORM pg_temp.team_assert(waitly_create_team(u,tid,'Example','Owner')='disabled','closed default');
 UPDATE waitly_team_settings SET enabled=true;
 PERFORM pg_temp.team_assert(waitly_create_team(u,tid,'Example','Owner')='created','create team');
 PERFORM pg_temp.team_assert(waitly_create_team(x,gen_random_uuid(),'Other','Other')='disabled','no paid owner');
 PERFORM pg_temp.team_assert(waitly_team_mutate(u,tid,'invite',jsonb_build_object('id',iid,'tokenHash',h,'emailHash',eh,'role','member'))='saved','invite');
 PERFORM pg_temp.team_assert(waitly_accept_team(x,vh,h,'Wrong')='not_found','email binding');
 PERFORM pg_temp.team_assert(waitly_accept_team(m,eh,h,'Member')='saved','accept');
 PERFORM pg_temp.team_assert(waitly_accept_team(x,eh,h,'Replay')='not_found','single use');
 PERFORM pg_temp.team_assert(waitly_team_mutate(m,tid,'invite',jsonb_build_object('id',vid,'tokenHash',vh,'emailHash',vh,'role','viewer'))='forbidden','member cannot invite');
 PERFORM pg_temp.team_assert(waitly_team_mutate(u,tid,'invite',jsonb_build_object('id',vid,'tokenHash',vh,'emailHash',vh,'role','viewer'))='saved','viewer invite');
 PERFORM pg_temp.team_assert(waitly_accept_team(v,vh,vh,'Viewer')='saved','viewer accepts');
 d:=jsonb_build_object('id',taskid,'title','Review quotes','assignee',m,'dueDate',current_date+7);
 PERFORM pg_temp.team_assert(waitly_team_mutate(v,tid,'task',d)='forbidden','viewer cannot create');
 PERFORM pg_temp.team_assert(waitly_team_mutate(u,tid,'task',d)='saved','assign');
 PERFORM pg_temp.team_assert(waitly_team_detail(x,tid) IS NULL,'outsider cannot read');
 PERFORM pg_temp.team_assert(jsonb_array_length(waitly_team_detail(v,tid)->'tasks')=1,'shared task visible');
 PERFORM pg_temp.team_assert(waitly_team_mutate(v,tid,'status',jsonb_build_object('id',taskid,'status','completed'))='forbidden','viewer cannot update');
 PERFORM pg_temp.team_assert(waitly_team_mutate(m,tid,'status',jsonb_build_object('id',taskid,'status','completed'))='saved','member assigned update');
 PERFORM pg_temp.team_assert(waitly_team_mutate(u,tid,'remove',jsonb_build_object('uid',u))='forbidden','owner cannot remove owner');
 UPDATE waitly_account_subscriptions SET status='revoked' WHERE owner_uid=u;
 PERFORM pg_temp.team_assert(waitly_team_detail(m,tid) IS NULL,'expired access closed');
 PERFORM pg_temp.team_assert(waitly_team_mutate(u,tid,'remove',jsonb_build_object('uid',m))='saved','owner can revoke after lapse');
END $$;
ROLLBACK;
