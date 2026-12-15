import {neon} from '@neondatabase/serverless';
import {limitRequest,limitActor} from '../../../lib/rate-limits.mjs';
import {requireCreator} from '../../../lib/creator-auth.mjs';
import {deadlineEditingReady} from '../../../lib/live-content.mjs';
import {isOutcomeId} from '../../../lib/share-vault.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
export async function POST(req){
 try{
  if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
  const raw=await req.text();if(raw.length>2048)return reply({error:'Request too large'},413);
  let body;try{body=JSON.parse(raw)}catch{return reply({error:'Invalid request'},400)}
  if(!body||typeof body!=='object'||Array.isArray(body)||!['list','count','read','read_all'].includes(body.action))return reply({error:'Invalid request'},400);
  if(!process.env.DATABASE_URL)return reply({error:'Database not configured'},503);
  const sql=neon(process.env.DATABASE_URL);await limitRequest(sql,req,'notices');const creator=await requireCreator(req);await limitActor(sql,'notices_owner',creator.uid);
  if(body.action==='count'){const rows=await sql`SELECT count(*)::integer AS unread FROM waitly_visible_notices WHERE owner_uid=${creator.uid} AND read_at IS NULL`;return reply({unread:rows[0]?.unread||0})}
  if(body.action==='read'){
   if(!isOutcomeId(body.id))return reply({error:'Notification not found'},404);
   const changed=await sql`UPDATE waitly_notices n SET read_at=coalesce(n.read_at,now()) FROM waitly_outcomes o WHERE n.id=${body.id}::uuid AND o.id=n.outcome_id AND o.owner_uid=${creator.uid} RETURNING n.id`;
   return changed.length?reply({ok:true}):reply({error:'Notification not found'},404);
  }
  if(body.action==='read_all'){
   await sql`UPDATE waitly_notices n SET read_at=now() FROM waitly_outcomes o WHERE o.id=n.outcome_id AND o.owner_uid=${creator.uid} AND n.read_at IS NULL`;
   return reply({ok:true});
  }
  // Catch up on deadlines when a creator opens the workspace, even without a scheduler.
  // The unique constraint deduplicates concurrent reads and scheduler events.
  if(await deadlineEditingReady(sql))await sql`SELECT waitly_sync_owner_notices(${creator.uid})`;
  else await sql`WITH candidates AS (
    SELECT id,status,deadline,updated_at,CASE WHEN status IN ('completed','declined','cancelled') THEN status WHEN deadline<=now() THEN 'overdue' ELSE 'due_soon' END AS kind
    FROM waitly_outcomes WHERE owner_uid=${creator.uid}
    AND (status IN ('completed','declined','cancelled') OR (status IN ('pending','in_progress') AND deadline<=now()+interval '24 hours'))
  )
  INSERT INTO waitly_notices(outcome_id,kind,created_at)
  SELECT id,kind,CASE WHEN status IN ('completed','declined','cancelled') THEN updated_at ELSE now() END FROM candidates
  ON CONFLICT(outcome_id,kind) DO NOTHING`;
  const notices=await sql`SELECT id,outcome_id,kind,created_at,read_at,title,deadline,status FROM waitly_visible_notices WHERE owner_uid=${creator.uid} ORDER BY (read_at IS NULL) DESC,created_at DESC,id DESC LIMIT 30`;
  const counts=await sql`SELECT count(*)::integer AS unread FROM waitly_visible_notices WHERE owner_uid=${creator.uid} AND read_at IS NULL`;
  return reply({notices,unread:counts[0]?.unread||0});
 }catch(e){if(e?.status===429)return Response.json({error:e.message},{status:429,headers:{'Cache-Control':'no-store','Retry-After':String(e.retryAfter)}});if([401,403,503].includes(e?.status))return reply({error:e.message},e.status);console.error('Waitly notice operation failed:',e?.code||'unknown');return reply({error:'Activity updates unavailable. Try again later.'},503)}
}
