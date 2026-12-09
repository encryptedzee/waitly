import {neon} from '@neondatabase/serverless';
import {allowed,digest,token,validToken,validateCreate,verifyKey} from '../../../lib/outcomes.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
function reply(data,status=200){return Response.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}})}
export async function POST(req){
 try{
  if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
  const raw=await req.text(); if(raw.length>12000)return reply({error:'Request too large'},413);
  let b;try{b=JSON.parse(raw)}catch{return reply({error:'Invalid request'},400)}
  if(!b||typeof b!=='object')return reply({error:'Invalid request'},400);
  if(!process.env.DATABASE_URL)return reply({error:'Database not configured'},503);
  const sql=neon(process.env.DATABASE_URL);
  if(b.action==='create'){
   if(!verifyKey(b.key,process.env.PREVIEW_KEY))return reply({error:'Preview access required'},401);
   let v;try{v=validateCreate(b)}catch(e){return reply({error:e.message},400)}
   const owner=token(),guest=token();
   const rows=await sql`WITH created AS (INSERT INTO waitly_outcomes(mode,title,description,deadline,owner_hash,guest_hash) VALUES (${v.mode},${v.title},${v.description},${v.deadline},${digest(owner)},${digest(guest)}) RETURNING id), logged AS (INSERT INTO waitly_events(outcome_id,actor,status) SELECT id,'owner','pending' FROM created RETURNING id) SELECT created.id FROM created,logged`;
   return reply({id:rows[0].id,owner,guest},201);
  }
  if(!['read','update'].includes(b.action)||!validToken(b.token))return reply({error:'Link not found'},404);
  const hash=digest(b.token);
  const rows=await sql`SELECT id,mode,title,description,deadline,status,created_at,updated_at,completed_at,CASE WHEN owner_hash=${hash} THEN 'owner' ELSE 'guest' END AS role FROM waitly_outcomes WHERE owner_hash=${hash} OR guest_hash=${hash}`;
  if(!rows.length)return reply({error:'Link not found'},404);
  let row=rows[0];
  if(b.action==='update'){
   if(!allowed(row.mode,row.role,row.status).includes(b.status))return reply({error:'This change is not allowed'},409);
   const note=typeof b.note==='string'?b.note.trim():'';
   if(note.length>500)return reply({error:'Note too long'},400);
   const changed=await sql`WITH updated AS (UPDATE waitly_outcomes SET status=${b.status},updated_at=now(),completed_at=CASE WHEN ${b.status}='completed' THEN now() ELSE NULL END WHERE id=${row.id} AND status=${row.status} RETURNING id), logged AS (INSERT INTO waitly_events(outcome_id,actor,status,note) SELECT id,${row.role},${b.status},${note} FROM updated RETURNING id) SELECT updated.id FROM updated,logged`;
   if(!changed.length)return reply({error:'Activity changed. Refresh and try again.'},409);
   return reply({ok:true});
  }
  const events=await sql`SELECT actor,status,note,created_at FROM waitly_events WHERE outcome_id=${row.id} ORDER BY id DESC LIMIT 100`;
  return reply({outcome:row,events,actions:allowed(row.mode,row.role,row.status)});
 }catch(e){console.error('Waitly operation failed:',e?.code||'unknown');return reply({error:'Service unavailable. Try again later.'},503)}
}
