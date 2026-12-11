\set ON_ERROR_STOP on
-- Synthetic fixtures, only on an ephemeral CI database.
CREATE FUNCTION pg_temp.assert_true(value boolean,message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'Assertion failed: %',message; END IF; END $$;
CREATE FUNCTION pg_temp.make_collection(u text,k text,t timestamptz DEFAULT now()) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE ident uuid:=gen_random_uuid(); out_id uuid;
BEGIN
 WITH created AS (
 INSERT INTO waitly_outcomes(id,mode,title,deadline,owner_hash,guest_hash,owner_uid,created_at)
 VALUES(ident,'request','Synthetic test',now()+interval '7 days',repeat(md5(ident::text||'owner'),2),repeat(md5(ident::text||'guest'),2),u,t) RETURNING id
 ), survey_config AS (
 INSERT INTO waitly_surveys(outcome_id,questions,target) SELECT id,'[{"prompt":"Feedback","type":"text","options":[]}]'::jsonb,200 FROM created RETURNING outcome_id
 ), visual_page AS (
 INSERT INTO waitly_presentations(outcome_id,presentation) SELECT id,jsonb_build_object('kind',k) FROM created WHERE k IS NOT NULL RETURNING outcome_id
 ) SELECT id INTO out_id FROM created;
 SET CONSTRAINTS waitly_research_created IMMEDIATE;
 SET CONSTRAINTS waitly_research_created DEFERRED;
 RETURN out_id;
END $$;
BEGIN;
DO $$
DECLARE a uuid; b uuid; old uuid; offer uuid; guest text; res text; u text:='neon:research-test';
BEGIN
 PERFORM pg_temp.assert_true((SELECT NOT paid_entitlements_enabled AND NOT paid_spend_enabled AND research_started_at IS NULL FROM waitly_commercial_settings),'closed defaults');
 old:=pg_temp.make_collection(u,'survey',now()-interval '2 hours');
 PERFORM pg_temp.assert_true((waitly_research_usage(u)->>'active')::boolean=false,'disabled usage');
 PERFORM pg_temp.assert_true(waitly_reserve_spend(u,gen_random_uuid(),1)='disabled','disabled provider spend');
 UPDATE waitly_commercial_settings SET research_started_at=now()-interval '1 hour';
 a:=pg_temp.make_collection(u,'survey'); b:=pg_temp.make_collection(u,'feedback');
 offer:=pg_temp.make_collection(u,'offer');
 PERFORM pg_temp.assert_true((waitly_research_usage(u)->>'surveysUsed')::integer=2,'two research creates only');
 BEGIN
  PERFORM pg_temp.make_collection(u,'poll');
  RAISE EXCEPTION 'Expected quota rejection';
 EXCEPTION WHEN SQLSTATE 'WQ001' THEN NULL; END;
 PERFORM pg_temp.assert_true((SELECT count(*)=4 FROM waitly_outcomes WHERE owner_uid=u),'rejected creation rolled back');
 FOR i IN 1..99 LOOP
  INSERT INTO waitly_survey_responses(outcome_id,response_hash,answers) VALUES(a,repeat(md5(i::text||'fixture'),2),'["ok"]');
 END LOOP;
 SELECT guest_hash INTO guest FROM waitly_outcomes WHERE id=a;
 res:=waitly_submit_survey(a,guest,repeat('a',64),'["ok"]');
 PERFORM pg_temp.assert_true(res='saved','last response accepted');
 PERFORM pg_temp.assert_true(waitly_submit_survey(a,guest,repeat('a',64),'["ok"]')='duplicate','duplicate not charged');
 BEGIN
  INSERT INTO waitly_survey_responses(outcome_id,response_hash,answers) VALUES(b,repeat('b',64),'["ok"]');
  RAISE EXCEPTION 'Expected response quota rejection';
 EXCEPTION WHEN SQLSTATE 'WQ002' THEN NULL; END;
 PERFORM pg_temp.assert_true((SELECT count(*)=0 FROM waitly_survey_responses WHERE outcome_id=b),'over-limit response rolled back');
 INSERT INTO waitly_survey_responses(outcome_id,response_hash,answers) VALUES(old,repeat('c',64),'["old"]'),(offer,repeat('d',64),'["offer"]');
 PERFORM pg_temp.assert_true((waitly_research_usage(u)->>'responsesUsed')::integer=100,'old links and nonresearch grandfathered/excluded');
 PERFORM pg_temp.assert_true((waitly_research_usage('neon:other')->>'responsesUsed')::integer=0,'per-owner isolation');
END $$;
DO $$
DECLARE u text:='neon:budget-test'; ref text:='synthetic-billing'; op uuid:=gen_random_uuid(); op2 uuid:=gen_random_uuid();
BEGIN
 INSERT INTO waitly_account_subscriptions(owner_uid,plan,status,valid_from,expires_at,verified_at,billing_reference)
 VALUES(u,'pro','active',now()-interval '1 day',now()+interval '29 days',now()-interval '1 day',ref);
 PERFORM pg_temp.assert_true(waitly_commercial_plan(u)='free','record alone cannot enable paid access');
 UPDATE waitly_commercial_settings SET paid_entitlements_enabled=true,paid_spend_enabled=true;
 PERFORM pg_temp.assert_true(waitly_commercial_plan(u)='pro','verified test plan');
 PERFORM pg_temp.assert_true((waitly_research_usage(u)->>'surveysLimit')::integer=10,'paid plan quota');
 PERFORM pg_temp.assert_true(waitly_reserve_spend(u,op,100)='no_budget','no implicit spend budget');
 INSERT INTO waitly_spend_budgets(owner_uid,billing_reference,period_start,period_end,cap_micros)
 SELECT owner_uid,billing_reference,valid_from,expires_at,1000 FROM waitly_account_subscriptions WHERE owner_uid=u;
 PERFORM pg_temp.assert_true(waitly_reserve_spend(u,op,800)='reserved','reserve before provider');
 PERFORM pg_temp.assert_true(waitly_reserve_spend(u,op,800)='already_recorded','no duplicate execution grant');
 PERFORM pg_temp.assert_true(waitly_reserve_spend(u,op2,201)='limit','atomic cap');
 PERFORM pg_temp.assert_true(waitly_settle_spend('neon:other',op,700)='not_found','cross-owner settlement blocked');
 PERFORM pg_temp.assert_true(waitly_settle_spend(u,op,700)='settled','record actual cost');
 PERFORM pg_temp.assert_true(waitly_settle_spend(u,op,700)='already_settled','idempotent settlement');
 PERFORM pg_temp.assert_true(waitly_settle_spend(u,op,701)='conflict','reject changed settlement');
 PERFORM pg_temp.assert_true(waitly_reserve_spend(u,op2,300)='reserved','unused reserve becomes available');
 UPDATE waitly_account_subscriptions SET status='revoked' WHERE owner_uid=u;
 PERFORM pg_temp.assert_true(waitly_reserve_spend(u,gen_random_uuid(),1)='not_entitled','revocation blocks new work');
 PERFORM pg_temp.assert_true(waitly_settle_spend(u,op2,310)='overrun','record provider overrun even after revocation');
 PERFORM pg_temp.assert_true((SELECT charged_micros=1010 AND reserved_micros=0 FROM waitly_spend_budgets WHERE owner_uid=u),'accurate cost ledger');
END $$;
-- Race fixtures are kept only in disposable CI database for the next step.
INSERT INTO waitly_research_usage_monthly(owner_uid,period_start,metric,used)
VALUES('neon:race-research',date_trunc('month',now() AT TIME ZONE 'UTC')::date,'responses',99);
INSERT INTO waitly_account_subscriptions(owner_uid,plan,status,valid_from,expires_at,verified_at,billing_reference)
VALUES('neon:race-spend','business','active',now()-interval '1 day',now()+interval '29 days',now()-interval '1 day','synthetic-race-billing');
INSERT INTO waitly_spend_budgets(owner_uid,billing_reference,period_start,period_end,cap_micros)
SELECT owner_uid,billing_reference,valid_from,expires_at,100 FROM waitly_account_subscriptions WHERE owner_uid='neon:race-spend';
COMMIT;
