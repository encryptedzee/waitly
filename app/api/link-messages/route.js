import {neon} from '@neondatabase/serverless';
import {requireCreator} from '../../../lib/creator-auth.mjs';
import {limitActor,limitRequest} from '../../../lib/rate-limits.mjs';
import {digest,validToken} from '../../../lib/outcomes.mjs';
import {isOutcomeId} from '../../../lib/share-vault.mjs';
import {linkMessageLimit,linkMessagingReady} from '../../../lib/link-messages.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const unavailable={error:'Conversation is unavailable.'};

export async function POST(req){
 try{
  if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
  const raw=await req.text();
  if(raw.length>14000)return reply({error:'Message is too long.'},413);
  let body;try{body=JSON.parse(raw)}catch{return reply({error:'Invalid request.'},400)}
  if(!body||!isOutcomeId(body.id)||!['list','send'].includes(body.action))return reply(unavailable,404);
  if(!process.env.DATABASE_URL)return reply(unavailable,503);
  const sql=neon(process.env.DATABASE_URL);
  await limitRequest(sql,req,'link_messages');

  let owner=null,hash=null,thread=null;
  if(body.managed===true){
   owner=(await requireCreator(req)).uid;
   if(body.thread!==null&&body.thread!==undefined){
    if(!isOutcomeId(body.thread))return reply(unavailable,404);
    thread=body.thread;
   }
  }else{
   if(!validToken(body.token)||body.thread!=null)return reply(unavailable,404);
   hash=digest(body.token);
  }
  await limitActor(sql,body.action==='send'?'link_message_send':'link_message_read',owner||hash);
  if(!await linkMessagingReady(sql))return reply(unavailable,503);

  if(body.action==='send'){
   const text=typeof body.text==='string'?body.text.trim():'';
   if(!text||text.length>linkMessageLimit||text.includes('\0')||!isOutcomeId(body.operationId)){
    return reply({error:'Enter a message of 1 to '+linkMessageLimit+' characters.'},400);
   }
   const [result]=await sql`SELECT waitly_send_link_message(${body.id}::uuid,${owner},${hash},${thread}::uuid,${body.operationId}::uuid,${text}) AS status`;
   if(result?.status==='sent')return reply({ok:true},201);
   if(result?.status==='not_found')return reply(unavailable,404);
   if(result?.status==='closed')return reply({error:'This conversation is closed.'},409);
   if(result?.status==='full')return reply({error:'This conversation has reached its message limit.'},409);
   return reply({error:'The message could not be saved.'},409);
  }

  const [result]=await sql`
   SELECT access.status,
    coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.id::text,'actor',m.actor,'body',m.body,'created_at',m.created_at) ORDER BY m.id)
     FROM waitly_link_messages m WHERE m.outcome_id=${body.id}::uuid AND m.thread_id=access.thread_id),'[]'::jsonb) AS messages
   FROM waitly_resolve_link_thread(${body.id}::uuid,${owner},${hash},${thread}::uuid) access`;
  return result?reply({messages:result.messages,canSend:['pending','in_progress'].includes(result.status)}):reply(unavailable,404);
 }catch(e){
  if(e?.status===429)return Response.json({error:e.message},{status:429,headers:{'Cache-Control':'private, no-store','Retry-After':String(e.retryAfter)}});
  if([401,403,503].includes(e?.status))return reply({error:e.message},e.status);
  console.error('Link message operation failed:',e?.code||'unknown');
  return reply(unavailable,503);
 }
}
