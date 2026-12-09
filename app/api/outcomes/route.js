import {neon} from '@neondatabase/serverless';
import {randomUUID} from 'node:crypto';
import {requireCreator} from '../../../lib/creator-auth.mjs';
import {sealShares,openShares,isOutcomeId} from '../../../lib/share-vault.mjs';
import {allowed,digest,token,validToken,validateCreate,validateParticipants,groupActions,verifyKey} from '../../../lib/outcomes.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
function reply(data,status=200){return Response.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}})}
export async function POST(req){
 try{
  if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
  const raw=await req.text();if(raw.length>12000)return reply({error:'Request too large'},413);
  let b;try{b=JSON.parse(raw)}catch{return reply({error:'Invalid request'},400)}
  if(!b||typeof b!=='object')return reply({error:'Invalid request'},400);
  if(!process.env.DATABASE_URL)return reply({error:'Database not configured'},503);
  const sql=neon(process.env.DATABASE_URL);
  const managed=['manage_read','manage_update'].includes(b.action);
  const creator=(managed||['create','list'].includes(b.action))?await requireCreator(req):null;
  if(b.action==='list'){
   const outcomes=await sql`SELECT id,mode,title,deadline,status,created_at,updated_at,completion_rule FROM waitly_outcomes WHERE owner_uid=${creator.uid} ORDER BY created_at DESC,id DESC LIMIT 100`;
   const counts=await sql`SELECT count(*)::integer AS total,count(*) FILTER (WHERE status IN ('pending','in_progress'))::integer AS active,count(*) FILTER (WHERE status='completed')::integer AS completed,count(*) FILTER (WHERE status IN ('pending','in_progress') AND deadline<=now())::integer AS overdue,count(*) FILTER (WHERE status IN ('pending','in_progress') AND deadline>now() AND deadline<=now()+interval '24 hours')::integer AS due_soon FROM waitly_outcomes WHERE owner_uid=${creator.uid}`;
   const priorities=await sql`SELECT id,mode,title,deadline,status,completion_rule,CASE WHEN deadline<=now() THEN 'overdue' ELSE 'due_soon' END AS attention FROM waitly_outcomes WHERE owner_uid=${creator.uid} AND status IN ('pending','in_progress') AND deadline<=now()+interval '24 hours' ORDER BY deadline ASC,id ASC LIMIT 8`;
   return reply({outcomes,counts:counts[0],priorities});
  }
  if(b.action==='create'){
   if(b.mode!=='request')return reply({error:'New Waitlys use the unified request flow.'},400);
   let v,names;try{v=validateCreate(b);names=validateParticipants(b,v.mode)}catch(e){return reply({error:e.message},400)}
   const id=randomUUID(),owner=token(),guest=token(),members=names.map(name=>({name,token:token()})),rule=members.length?'all':'single';
   const shares=members.length?{participants:members}:{guest};
   const encrypted=sealShares(shares,process.env.WAITLY_LINK_KEY,creator.uid,id);
   const packed=JSON.stringify(members.map(m=>({name:m.name,token_hash:digest(m.token)})));
   const rows=await sql`WITH created AS (INSERT INTO waitly_outcomes(id,mode,title,description,deadline,owner_hash,guest_hash,completion_rule,owner_uid,share_ciphertext) VALUES (${id},${v.mode},${v.title},${v.description},${v.deadline},${digest(owner)},${digest(guest)},${rule},${creator.uid},${encrypted}) RETURNING id), members AS (INSERT INTO waitly_participants(outcome_id,name,token_hash) SELECT created.id,p.name,p.token_hash FROM created CROSS JOIN jsonb_to_recordset(${packed}::jsonb) AS p(name text,token_hash text) RETURNING id), logged AS (INSERT INTO waitly_events(outcome_id,actor,status) SELECT id,'owner','pending' FROM created RETURNING id) SELECT created.id FROM created,logged`;
   return reply({id:rows[0].id,...shares},201);
  }
  if(!managed&&!['read','update'].includes(b.action))return reply({error:'Unknown action'},400);
  if(managed&&!isOutcomeId(b.id))return reply({error:'Activity not found'},404);
  if(!managed&&!validToken(b.token))return reply({error:'Link not found'},404);
  const hash=managed?null:digest(b.token);
  const rows=managed?await sql`SELECT id,mode,title,description,deadline,status,created_at,updated_at,completed_at,completion_rule,share_ciphertext,NULL::uuid AS member_id,NULL::text AS member_name,NULL::text AS member_status,'owner' AS role FROM waitly_outcomes WHERE id=${b.id}::uuid AND owner_uid=${creator.uid}`:await sql`SELECT o.id,o.mode,o.title,o.description,o.deadline,o.status,o.created_at,o.updated_at,o.completed_at,o.completion_rule,m.id AS member_id,m.name AS member_name,m.status AS member_status,CASE WHEN o.owner_uid IS NULL AND o.owner_hash=${hash} THEN 'owner' WHEN m.id IS NOT NULL THEN 'participant' ELSE 'guest' END AS role FROM waitly_outcomes o LEFT JOIN waitly_participants m ON m.outcome_id=o.id AND m.token_hash=${hash} WHERE (o.owner_uid IS NULL AND o.owner_hash=${hash}) OR (o.completion_rule='single' AND o.guest_hash=${hash}) OR m.id IS NOT NULL`;
  if(!rows.length)return reply({error:'Link not found'},404);
  const {share_ciphertext,...row}=rows[0];
  const actions=row.role==='participant'?groupActions(row.status,row.member_status):allowed(row.mode,row.role,row.status);
  if(['update','manage_update'].includes(b.action)){
   if(!actions.includes(b.status))return reply({error:'This change is not allowed'},409);
   const note=typeof b.note==='string'?b.note.trim():'';
   if(note.length>500)return reply({error:'Note too long'},400);
   if(row.role==='participant'){
    const result=await sql`SELECT waitly_member_update(${hash},${b.status},${note}) AS ok`;
    if(!result[0]?.ok)return reply({error:'Activity changed. Refresh and try again.'},409);
   }else{
    const changed=await sql`WITH updated AS (UPDATE waitly_outcomes SET status=${b.status},updated_at=now(),completed_at=CASE WHEN ${b.status}='completed' THEN now() ELSE NULL END WHERE id=${row.id} AND status=${row.status} RETURNING id), logged AS (INSERT INTO waitly_events(outcome_id,actor,status,note) SELECT id,${row.role},${b.status},${note} FROM updated RETURNING id) SELECT updated.id FROM updated,logged`;
    if(!changed.length)return reply({error:'Activity changed. Refresh and try again.'},409);
   }
   return reply({ok:true});
  }
  const events=await sql`SELECT e.actor,e.status,e.note,e.created_at,p.name AS participant_name FROM waitly_events e LEFT JOIN waitly_participants p ON p.id=e.participant_id WHERE e.outcome_id=${row.id} AND (${row.role}<>'participant' OR e.participant_id IS NULL OR e.participant_id=${row.member_id}::uuid) ORDER BY e.id DESC LIMIT 100`;
  let participants=[],counts=null,followups=[];
  if(row.completion_rule==='all'){
   const grouped=await sql`SELECT status,count(*)::integer AS count FROM waitly_participants WHERE outcome_id=${row.id} GROUP BY status`;
   counts={pending:0,in_progress:0,completed:0,declined:0,total:0};
   for(const g of grouped){counts[g.status]=g.count;counts.total+=g.count}
   if(row.role==='owner')participants=await sql`SELECT name,status,updated_at FROM waitly_participants WHERE outcome_id=${row.id} ORDER BY name`;
  }
  if(row.role==='owner')followups=await sql`SELECT kind,state,created_at FROM waitly_followups WHERE outcome_id=${row.id} ORDER BY id DESC`;
  const shares=managed&&share_ciphertext?openShares(share_ciphertext,process.env.WAITLY_LINK_KEY,creator.uid,row.id):null;
  return reply({outcome:row,events,actions,participants,counts,followups,shares});
 }catch(e){if([401,403,503].includes(e?.status))return reply({error:e.message},e.status);console.error('Waitly operation failed:',e?.code||'unknown');return reply({error:'Service unavailable. Try again later.'},503)}
}
