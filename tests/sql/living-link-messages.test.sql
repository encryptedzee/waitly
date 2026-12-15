BEGIN;
DO $$
DECLARE
 group_id uuid:=gen_random_uuid();
 reusable_id uuid:=gen_random_uuid();
 direct_id uuid:=gen_random_uuid();
 first_member uuid:=gen_random_uuid();
 second_member uuid:=gen_random_uuid();
 op uuid:=gen_random_uuid();
 owner text:='neon:messages-owner';
BEGIN
 INSERT INTO waitly_outcomes(id,mode,title,deadline,owner_hash,guest_hash,completion_rule,owner_uid)
 VALUES
 (group_id,'request','Named request',now()+interval '1 day',repeat('a',64),repeat('b',64),'all',owner),
 (direct_id,'request','Direct request',now()+interval '1 day',repeat('c',64),repeat('d',64),'single',owner),
 (reusable_id,'request','Open survey',now()+interval '1 day',repeat('e',64),repeat('f',64),'single',owner);
 INSERT INTO waitly_participants(id,outcome_id,name,token_hash) VALUES
 (first_member,group_id,'First',repeat('0',64)),(second_member,group_id,'Second',repeat('1',64));
 INSERT INTO waitly_surveys(outcome_id,questions,target) VALUES
 (reusable_id,'[{"prompt":"Choose","type":"choice","options":["A","B"]}]'::jsonb,5);

 IF NOT EXISTS (SELECT 1 FROM waitly_resolve_link_thread(group_id,NULL,repeat('0',64),NULL) WHERE thread_id=first_member)
 OR NOT EXISTS (SELECT 1 FROM waitly_resolve_link_thread(group_id,owner,NULL,second_member) WHERE thread_id=second_member)
 OR NOT EXISTS (SELECT 1 FROM waitly_resolve_link_thread(direct_id,NULL,repeat('d',64),NULL)) THEN
  RAISE EXCEPTION 'Valid owner and private recipient flows must resolve';
 END IF;

 IF EXISTS(SELECT 1 FROM waitly_resolve_link_thread(group_id,NULL,repeat('0',64),second_member))
 OR EXISTS(SELECT 1 FROM waitly_resolve_link_thread(group_id,'neon:another-owner',NULL,first_member))
 OR EXISTS(SELECT 1 FROM waitly_resolve_link_thread(group_id,owner,NULL,NULL))
 OR EXISTS(SELECT 1 FROM waitly_resolve_link_thread(reusable_id,NULL,repeat('f',64),NULL))
 OR EXISTS(SELECT 1 FROM waitly_resolve_link_thread(reusable_id,owner,NULL,NULL)) THEN
  RAISE EXCEPTION 'Other recipients, other owners, and reusable links must be excluded';
 END IF;

 IF waitly_send_link_message(group_id,owner,NULL,first_member,op,'Creator message')<>'sent'
 OR waitly_send_link_message(group_id,owner,NULL,first_member,op,'Creator message')<>'sent'
 OR waitly_send_link_message(group_id,owner,NULL,first_member,op,'Changed payload')<>'conflict' THEN
  RAISE EXCEPTION 'Message retries must be idempotent and reject changes';
 END IF;
 IF waitly_send_link_message(group_id,NULL,repeat('0',64),NULL,gen_random_uuid(),'Response')<>'sent' THEN
  RAISE EXCEPTION 'Recipient cannot send to their own thread';
 END IF;
 IF (SELECT count(*) FROM waitly_link_messages WHERE outcome_id=group_id AND thread_id=first_member)<>2
 OR EXISTS(SELECT 1 FROM waitly_link_messages WHERE outcome_id=group_id AND thread_id=second_member) THEN
  RAISE EXCEPTION 'Both sides must write only to the correct thread';
 END IF;

 UPDATE waitly_outcomes SET status='completed' WHERE id=direct_id;
 IF waitly_send_link_message(direct_id,owner,NULL,NULL,gen_random_uuid(),'Closed')<>'closed' THEN
  RAISE EXCEPTION 'Closed conversations cannot accept messages';
 END IF;
 UPDATE waitly_outcomes SET status='cancelled' WHERE id=group_id;
 IF EXISTS(SELECT 1 FROM waitly_resolve_link_thread(group_id,owner,NULL,first_member))
 OR EXISTS(SELECT 1 FROM waitly_resolve_link_thread(group_id,NULL,repeat('0',64),NULL)) THEN
  RAISE EXCEPTION 'Cancelled links cannot expose their conversations';
 END IF;
END;
$$;
ROLLBACK;
