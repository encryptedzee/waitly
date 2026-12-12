\set ON_ERROR_STOP on
CREATE FUNCTION pg_temp.amp_assert(ok boolean,msg text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Amplify assertion: %',msg; END IF; END $$;
BEGIN;
DO $$
DECLARE u text:='neon:amplify-test'; x text:='neon:amplify-other'; oid uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid(); named_id uuid:=gen_random_uuid(); ch uuid:=gen_random_uuid(); ch2 uuid:=gen_random_uuid(); code uuid; r jsonb;
 h text:=repeat('a',64); h2 text:=repeat('b',64); k1 text:=repeat('1',64); k2 text:=repeat('2',64); k3 text:=repeat('3',64); k4 text:=repeat('4',64); k5 text:=repeat('5',64);
BEGIN
 INSERT INTO waitly_outcomes(id,mode,title,deadline,owner_hash,guest_hash,owner_uid,completion_rule) VALUES
 (oid,'request','Campaign A',now()+interval '1 day',repeat('c',64),h,u,'single'),
 (other_id,'request','Campaign B',now()+interval '1 day',repeat('d',64),h2,x,'single'),
 (named_id,'request','Private',now()+interval '1 day',repeat('e',64),repeat('f',64),u,'all');
 INSERT INTO waitly_surveys(outcome_id,questions,target,relay,outreach_enabled) VALUES
 (oid,'[{"type":"text","prompt":"Feedback"}]',20,true,true),(other_id,'[{"type":"text","prompt":"Feedback"}]',20,true,true),(named_id,'[{"type":"text","prompt":"Feedback"}]',20,false,false);
 PERFORM pg_temp.amp_assert(waitly_amplify_change(x,oid,'create',ch,'Cross-owner','email')='not_found','cross owner');
 PERFORM pg_temp.amp_assert(waitly_amplify_change(u,named_id,'create',ch,'Private','email')='not_found','named excluded');
 PERFORM pg_temp.amp_assert(waitly_amplify_change(u,oid,'create',ch,'Newsletter','email')='saved','channel created');
 PERFORM pg_temp.amp_assert(waitly_amplify_change(u,oid,'create',ch2,'Store','website')='saved','second channel');
 PERFORM pg_temp.amp_assert((SELECT count(*)=0 FROM waitly_relay_visits WHERE outcome_id=oid),'no synthetic visits');
 PERFORM pg_temp.amp_assert((waitly_record_relay(h,k1,ch,'visit')->>'status')='ok','first tracked visit');
 PERFORM pg_temp.amp_assert((waitly_record_relay(h,k1,ch2,'visit')->>'status')='ok','repeat visit');
 PERFORM pg_temp.amp_assert((SELECT channel_id=ch FROM waitly_relay_visits WHERE outcome_id=oid AND browser_hash=k1),'first source fixed');
 code:=(waitly_record_relay(h,k1,ch,'share')->>'code')::uuid;
 PERFORM pg_temp.amp_assert((waitly_record_relay(h,k2,code,'visit')->>'status')='ok','referral');
 PERFORM pg_temp.amp_assert((SELECT channel_id=ch AND source_id=code FROM waitly_relay_visits WHERE outcome_id=oid AND browser_hash=k2),'inherited attribution');
 PERFORM pg_temp.amp_assert((waitly_record_relay(h2,k3,ch,'visit')->>'status')='ok','foreign code still permits ordinary visit');
 PERFORM pg_temp.amp_assert((SELECT channel_id IS NULL FROM waitly_relay_visits WHERE outcome_id=other_id AND browser_hash=k3),'no cross outcome attribution');
 PERFORM pg_temp.amp_assert(waitly_submit_survey(oid,h,k1,'["Excellent"]')='saved','matched response');
 PERFORM pg_temp.amp_assert(waitly_submit_survey(oid,h,k4,'["Unmatched"]')='saved','unmatched response');
 PERFORM pg_temp.amp_assert(waitly_amplify_report(x,oid) IS NULL,'report private');
 PERFORM pg_temp.amp_assert(waitly_amplify_change(u,oid,'disable',ch,NULL,NULL)='saved','disable');
 PERFORM pg_temp.amp_assert((waitly_record_relay(h,k5,code,'visit')->>'status')='ok','disabled channel link stays usable');
 PERFORM pg_temp.amp_assert((SELECT channel_id IS NULL AND source_id=code FROM waitly_relay_visits WHERE outcome_id=oid AND browser_hash=k5),'disabled channel not inherited; referral remains');
 r:=waitly_amplify_report(u,oid);
 PERFORM pg_temp.amp_assert((r->'totals'->>'visits')::int=3 AND (r->'totals'->>'responses')::int=2 AND (r->'totals'->>'measuredResponses')::int=1 AND (r->'totals'->>'unattributedVisits')::int=1,'measured vs total');
 PERFORM pg_temp.amp_assert(jsonb_array_length(r->'channels')=2 AND jsonb_array_length(r->'daily')=14,'report shape');
 PERFORM pg_temp.amp_assert(EXISTS(SELECT 1 FROM jsonb_array_elements(r->'channels') c WHERE c->>'id'=ch::text AND (c->>'visits')::int=2 AND (c->>'measuredResponses')::int=1 AND (c->>'referred')::int=1),'channel counts');
 PERFORM pg_temp.amp_assert(jsonb_array_length(waitly_amplify_list(u))=1,'list excludes private and other owners');
 FOR i IN 1..10 LOOP PERFORM pg_temp.amp_assert(waitly_amplify_change(u,oid,'create',gen_random_uuid(),'Extra '||i,'other')='saved','within cap'); END LOOP;
 PERFORM pg_temp.amp_assert(waitly_amplify_change(u,oid,'create',gen_random_uuid(),'Too many','other')='limit','cap');
 PERFORM pg_temp.amp_assert(waitly_set_relay(oid,u,false),'turn off measurement');
 PERFORM pg_temp.amp_assert((waitly_record_relay(h,repeat('6',64),ch2,'visit')->>'status')='unavailable','opt-out');
 PERFORM pg_temp.amp_assert((waitly_amplify_report(u,oid)->>'trackingOpen')::boolean=false,'history retained after opt-out');
 PERFORM pg_temp.amp_assert(waitly_amplify_change(u,oid,'disable',ch2,NULL,NULL)='saved','disable after opt-out');
END $$;
ROLLBACK;
