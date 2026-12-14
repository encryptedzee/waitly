import test from 'node:test';
import assert from 'node:assert/strict';
import {followupCron,followupSchedulerMode,cloudflareFollowupsReady,runCloudflareFollowups,followupConfigIssue} from '../lib/cloudflare-followups.mjs';
const cron={cron:followupCron},env={WAITLY_FOLLOWUP_SCHEDULER:'cloudflare',CRON_SECRET:'test-only-secret-'.repeat(3),WAITLY_PREVIEW_ORIGIN:'https://fultrail.example'};
test('Cloudflare cron defaults to off and ignores unexpected triggers',async()=>{
 let calls=0;const dispatch=()=>{calls++};
 for(const vars of [{},{...env,WAITLY_FOLLOWUP_SCHEDULER:'disabled'},{...env,WAITLY_FOLLOWUP_SCHEDULER:'typo'}])assert.equal(await runCloudflareFollowups(cron,vars,dispatch),'disabled');
 assert.equal(await runCloudflareFollowups({cron:'* * * * *'},env,dispatch),'disabled');
 assert.equal(calls,0);assert.equal(followupSchedulerMode({}),'legacy');assert.equal(followupSchedulerMode({WAITLY_FOLLOWUP_SCHEDULER:'typo'}),'disabled');
});
test('enabled cron uses only the existing authenticated follow-up endpoint',async()=>{
 assert.equal(cloudflareFollowupsReady(env),true);
 assert.equal(await runCloudflareFollowups(cron,env,async request=>{
  assert.equal(request.url,'https://fultrail.example/api/cron/follow-ups');
  assert.equal(request.method,'GET');
  assert.equal(request.headers.get('authorization'),'Bearer '+env.CRON_SECRET);
  assert.equal(request.redirect,'manual');
  return Response.json({queued:0});
 }),'completed');
});
test('missing secrets or invalid origin fail closed without dispatch',async()=>{
 let calls=0;
 for(const vars of [{...env,CRON_SECRET:'short'},{...env,CRON_SECRET:env.CRON_SECRET+'\n'},{...env,WAITLY_PREVIEW_ORIGIN:'http://example.test'},{...env,WAITLY_PREVIEW_ORIGIN:'https://user:password@example.test'},{...env,WAITLY_PREVIEW_ORIGIN:'https://example.test/path'}]){
  assert.equal(cloudflareFollowupsReady(vars),false);
  await assert.rejects(runCloudflareFollowups(cron,vars,()=>{calls++}),/configuration invalid/);
 }
 assert.equal(calls,0);
});
test('failed, redirected or disabled route is never marked completed',async()=>{
 for(const response of [Response.json({error:'Unauthorized'},{status:401}),Response.redirect('https://example.test'),Response.json({status:'disabled'})])await assert.rejects(runCloudflareFollowups(cron,env,async()=>response),/execution failed/);
});

test('readiness reports fixed safe reason codes, never config values',()=>{
 assert.equal(followupConfigIssue(env),null);
 assert.equal(followupConfigIssue({}), 'SCHEDULER_NOT_ENABLED');
 assert.equal(followupConfigIssue({...env,CRON_SECRET:'short'}),'CRON_SECRET_MISSING_OR_SHORT');
 assert.equal(followupConfigIssue({...env,CRON_SECRET:env.CRON_SECRET+'\n'}),'CRON_SECRET_WHITESPACE');
 assert.equal(followupConfigIssue({...env,CRON_SECRET:env.CRON_SECRET+'\u200b'}),'CRON_SECRET_INVALID_CHARACTERS');
 assert.equal(followupConfigIssue({...env,WAITLY_PREVIEW_ORIGIN:'http://example.test'}),'ORIGIN_INVALID');
});
