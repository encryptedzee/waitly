import {neon} from '@neondatabase/serverless';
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
  if(b.action==='create'){
   if(!verifyKey(b.key,process.env.PREVIEW_KEY))return reply({error:'Preview access required'},401);
   let v,names;try{v=validateCreate(b);names=validateParticipants(b,v.mode)}catch(e){return reply({error:e.message},400)}
   const owner=token(),guest=token(),members=names.map(name=>({name,token:token()})),rule=members.length?'all':'single';
   const packed=JSON.stringify(members.map(m=>({name:m.name,token_hash:digest(m.token)})));
   const rows=await sql`WITH created AS (INSERT INTO waitly_outcomes(mode,title,description,deadline,owner_hash,guest_hash,completion_rule) VALUES (${v.mode},${v.title},${v.description},${v.deadline},${digest(owner)},${digest(guest)},${rule}) RETURNING id), members AS (INSERT INTO waitly_participants(outcome_id,name,token_hash) SELECT created.id,p.name,p.token_hash FROM created CROSS JOIN jsonb_to_recordset(${packed}::jsonb) AS p(name text,token_hash text) RETURNING id), logged AS (INSERT INTO waitly_events(outcome_id,actor,status) SELECT id,'owner','pending' FROM created RETURNING id) SELECT created.id FROM created,logged`;
   return reply({id:rows[0].id,owner,...(members.length?{participants:members}:{guest})},201);
  }
  if(!['read','update'].includes(b.action)||!validToken(b.token))return reply({error:'Link not found'},404);
  const hash=digest(b.token);
  const rows=await sql`SELECT o.id,o.mode,o.title,o.description,o.deadline,o.status,o.created_at,o.updated_at,o.completed_at,o.completion_rule,m.id AS member_id,m.name AS member_name,m.status AS member_status,CASE WHEN o.owner_hash=${hash} THEN 'owner' WHEN m.id IS NOT NULL THEN 'participant' ELSE 'guest' END AS role FROM waitly_outcomes o LEFT JOIN waitly_participants m ON m.outcome_id=o.id AND m.token_hash=${hash} WHERE o.owner_hash=${hash} OR (o.completion_rule='single' AND o.guest_hash=${hash}) OR m.id IS NOT NULL`;
  if(!rows.length)return reply({error:'Link not found'},404);
  const row=rows[0];
  const actions=row.role==='participant'?groupActions(row.status,row.member_status):allowed(row.mode,row.role,row.status);
  if(b.action==='update'){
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
  return reply({outcome:row,events,actions,participants,counts,followups});
 }catch(e){console.error('Waitly operation failed:',e?.code||'unknown');return reply({error:'Service unavailable. Try again later.'},503)}
}
