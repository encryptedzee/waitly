import {neon} from '@neondatabase/serverless';
import {aiConfigured} from '../../../lib/ai-policy.mjs';
import {planBillingActive} from '../../../lib/plans.mjs';
import {filesEnabled} from '../../../lib/file-policy.mjs';
import {readVapid,automaticPushEnabled} from '../../../lib/push-config.mjs';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(){
 let databaseReachable=false,pushSchemaReady=false,fileSchemaReady=false,surveySchemaReady=false,followupSchemaReady=false,rateLimitSchemaReady=false,relaySchemaReady=false,studioSchemaReady=false,accountSchemaReady=false,lastFollowupScan=null;
 const databaseConfigured=Boolean(process.env.DATABASE_URL);
 if(databaseConfigured)try{
  const sql=neon(process.env.DATABASE_URL);
  const [row]=await sql`SELECT to_regclass('public.waitly_outcomes') IS NOT NULL AS ready,
   (to_regclass('public.waitly_push_devices') IS NOT NULL AND to_regclass('public.waitly_push_test_limits') IS NOT NULL AND to_regclass('public.waitly_push_deliveries') IS NOT NULL AND to_regclass('public.waitly_eligible_push') IS NOT NULL) AS push_ready,(to_regclass('public.waitly_file_requests') IS NOT NULL AND to_regclass('public.waitly_files') IS NOT NULL) AS file_ready,(to_regclass('public.waitly_surveys') IS NOT NULL AND to_regclass('public.waitly_survey_responses') IS NOT NULL) AS survey_ready,(to_regclass('public.waitly_visible_notices') IS NOT NULL AND to_regclass('public.waitly_followup_health') IS NOT NULL) AS followup_ready,(to_regclass('public.waitly_rate_limits') IS NOT NULL AND to_regprocedure('public.waitly_take_rate(text,text,integer,integer)') IS NOT NULL) AS rate_ready,(to_regclass('public.waitly_relay_visits') IS NOT NULL AND to_regprocedure('public.waitly_record_relay(text,text,uuid,text)') IS NOT NULL AND to_regprocedure('public.waitly_set_relay(uuid,text,boolean)') IS NOT NULL) AS relay_ready,(to_regclass('public.waitly_presentations') IS NOT NULL) AS studio_ready,(to_regclass('public.waitly_account_subscriptions') IS NOT NULL) AS account_ready`;
  databaseReachable=row?.ready===true;pushSchemaReady=row?.push_ready===true;fileSchemaReady=row?.file_ready===true;surveySchemaReady=row?.survey_ready===true;followupSchemaReady=row?.followup_ready===true;rateLimitSchemaReady=row?.rate_ready===true;relaySchemaReady=row?.relay_ready===true;studioSchemaReady=row?.studio_ready===true;accountSchemaReady=row?.account_ready===true;if(followupSchemaReady){const [scan]=await sql`SELECT last_scan_at FROM waitly_followup_health WHERE singleton=true`;lastFollowupScan=scan?.last_scan_at||null}
 }catch{}
 return Response.json({service:'waitly',status:databaseReachable?'ok':'degraded',databaseConfigured,databaseReachable,authConfigured:Boolean(process.env.NEON_AUTH_BASE_URL&&process.env.NEON_AUTH_COOKIE_SECRET?.length>=32&&process.env.WAITLY_PREVIEW_EMAILS&&process.env.WAITLY_PREVIEW_ORIGIN),linkVaultConfigured:/^[A-Za-z0-9_-]{43}$/.test(process.env.WAITLY_LINK_KEY||''),pushSchemaReady,fileSchemaReady,surveySchemaReady,followupSchemaReady,rateLimitSchemaReady,relaySchemaReady,studioSchemaReady,accountSchemaReady,deadlineSchedulerConfigured:Boolean(process.env.CRON_SECRET?.length>=32),lastFollowupScan,fileStorageConfigured:filesEnabled(),aiConfigured:planBillingActive&&aiConfigured(),pushKeysValid:!!readVapid(),automaticPushConfigured:automaticPushEnabled()},{status:databaseReachable?200:503,headers:{'Cache-Control':'no-store'}})
}
