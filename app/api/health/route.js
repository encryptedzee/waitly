import {neon} from '@neondatabase/serverless';
import {readVapid,automaticPushEnabled} from '../../../lib/push-config.mjs';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(){
 let databaseReachable=false,pushSchemaReady=false;
 const databaseConfigured=Boolean(process.env.DATABASE_URL);
 if(databaseConfigured)try{
  const sql=neon(process.env.DATABASE_URL);
  const [row]=await sql`SELECT to_regclass('public.waitly_outcomes') IS NOT NULL AS ready,
   (to_regclass('public.waitly_push_devices') IS NOT NULL AND to_regclass('public.waitly_push_test_limits') IS NOT NULL AND to_regclass('public.waitly_push_deliveries') IS NOT NULL AND to_regclass('public.waitly_eligible_push') IS NOT NULL) AS push_ready`;
  databaseReachable=row?.ready===true;pushSchemaReady=row?.push_ready===true
 }catch{}
 return Response.json({service:'waitly',status:databaseReachable?'ok':'degraded',databaseConfigured,databaseReachable,authConfigured:Boolean(process.env.NEON_AUTH_BASE_URL&&process.env.NEON_AUTH_COOKIE_SECRET?.length>=32&&process.env.WAITLY_PREVIEW_EMAILS&&process.env.WAITLY_PREVIEW_ORIGIN),linkVaultConfigured:/^[A-Za-z0-9_-]{43}$/.test(process.env.WAITLY_LINK_KEY||''),pushSchemaReady,pushKeysValid:!!readVapid(),automaticPushConfigured:automaticPushEnabled()},{status:databaseReachable?200:503,headers:{'Cache-Control':'no-store'}})
}
