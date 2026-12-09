import {neon} from '@neondatabase/serverless';
import {randomUUID} from 'node:crypto';
import {filesEnabled} from '../../../lib/file-policy.mjs';
import {validateMilestones,trackingAction} from '../../../lib/milestones.mjs';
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
  const managed=['manage_read','manage_update','manage_track'].includes(b.action);
  const creator=(managed||['create','list'].includes(b.action))?await requireCreator(req):null;
  if(b.action==='list'){
   const outcomes=await sql`SELECT id,mode,title,deadline,status,created_at,updated_at,completion_rule FROM waitly_outcomes WHERE owner_uid=${creator.uid} ORDER BY created_at DESC,id DESC LIMIT 100`;
   const counts=await sql`SELECT count(*)::integer AS total,count(*) FILTER (WHERE status IN ('pending','in_progress'))::integer AS active,count(*) FILTER (WHERE status='completed')::integer AS completed,count(*) FILTER (WHERE status IN ('pending','in_progress') AND deadline<=now())::integer AS overdue,count(*) FILTER (WHERE status IN ('pending','in_progress') AND deadline>now() AND deadline<=now()+interval '24 hours')::integer AS due_soon FROM waitly_outcomes WHERE owner_uid=${creator.uid}`;
   const priorities=await sql`SELECT id,mode,title,deadline,status,completion_rule,CASE WHEN deadline<=now() THEN 'overdue' ELSE 'due_soon' END AS attention FROM waitly_outcomes WHERE owner_uid=${creator.uid} AND status IN ('pending','in_progress') AND deadline<=now()+interval '24 hours' ORDER BY deadline ASC,id ASC LIMIT 8`;
   const trackingAlerts=await sql`SELECT o.id,o.title,o.deadline,p.issue_text IS NOT NULL AS blocked,(SELECT count(*)::integer FROM waitly_milestones m WHERE m.outcome_id=o.id AND m.state='submitted') AS review_count,NOT EXISTS(SELECT 1 FROM waitly_milestones m WHERE m.outcome_id=o.id AND m.state<>'accepted') AS ready_for_final FROM waitly_outcomes o JOIN waitly_tracked_projects p ON p.outcome_id=o.id WHERE o.owner_uid=${creator.uid} AND o.status IN ('pending','in_progress') AND (p.issue_text IS NOT NULL OR EXISTS(SELECT 1 FROM waitly_milestones m WHERE m.outcome_id=o.id AND m.state='submitted') OR (p.accepted_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM waitly_milestones m WHERE m.outcome_id=o.id AND m.state<>'accepted'))) ORDER BY (p.issue_text IS NOT NULL) DESC,o.deadline,o.id LIMIT 20`;
   return reply({outcomes,counts:counts[0],priorities,trackingAlerts});
  }
  if(b.action==='create'){
   if(b.mode!=='request')return reply({error:'New Waitlys use the unified request flow.'},400);
   let v,names,milestones;try{v=validateCreate(b);names=validateParticipants(b,v.mode);milestones=validateMilestones(b.milestones,names)}catch(e){return reply({error:e.message},400)}
   if(b.fileRequest!==undefined&&typeof b.fileRequest!=='boolean')return reply({error:'Invalid file request'},400);const fileRequest=b.fileRequest===true;if(fileRequest&&(!filesEnabled()||milestones.length))return reply({error:'Document collection is not available.'},409);
   const id=randomUUID(),owner=token(),guest=token(),members=names.map(name=>({name,token:token()})),rule=members.length?'all':'single';
   const shares=members.length?{participants:members}:{guest};
   const encrypted=sealShares(shares,process.env.WAITLY_LINK_KEY,creator.uid,id);
   const packed=JSON.stringify(members.map(m=>({name:m.name,token_hash:digest(m.token)})));
   const plan=JSON.stringify(milestones.map((title,i)=>({position:i+1,title})));const rows=await sql`WITH created AS (INSERT INTO waitly_outcomes(id,mode,title,description,deadline,owner_hash,guest_hash,completion_rule,owner_uid,share_ciphertext) VALUES (${id},${v.mode},${v.title},${v.description},${v.deadline},${digest(owner)},${digest(guest)},${rule},${creator.uid},${encrypted}) RETURNING id), file_request AS (INSERT INTO waitly_file_requests(outcome_id) SELECT id FROM created WHERE ${fileRequest}::boolean RETURNING outcome_id), project AS (INSERT INTO waitly_tracked_projects(outcome_id) SELECT id FROM created WHERE jsonb_array_length(${plan}::jsonb)>0 RETURNING outcome_id), checklist AS (INSERT INTO waitly_milestones(outcome_id,position,title) SELECT project.outcome_id,m.position,m.title FROM project CROSS JOIN jsonb_to_recordset(${plan}::jsonb) AS m(position integer,title text) RETURNING outcome_id), members AS (INSERT INTO waitly_participants(outcome_id,name,token_hash) SELECT created.id,p.name,p.token_hash FROM created CROSS JOIN jsonb_to_recordset(${packed}::jsonb) AS p(name text,token_hash text) RETURNING id), logged AS (INSERT INTO waitly_events(outcome_id,actor,status) SELECT id,'owner','pending' FROM created RETURNING id) SELECT created.id FROM created,logged`;
   return reply({id:rows[0].id,...shares},201);
  }
  if(!managed&&!['read','update','track'].includes(b.action))return reply({error:'Unknown action'},400);
  if(managed&&!isOutcomeId(b.id))return reply({error:'Activity not found'},404);
  if(!managed&&!validToken(b.token))return reply({error:'Link not found'},404);
  const hash=managed?null:digest(b.token);
  const rows=managed?await sql`SELECT id,mode,title,description,deadline,status,created_at,updated_at,completed_at,completion_rule,share_ciphertext,NULL::uuid AS member_id,NULL::text AS member_name,NULL::text AS member_status,'owner' AS role FROM waitly_outcomes WHERE id=${b.id}::uuid AND owner_uid=${creator.uid}`:await sql`SELECT o.id,o.mode,o.title,o.description,o.deadline,o.status,o.created_at,o.updated_at,o.completed_at,o.completion_rule,m.id AS member_id,m.name AS member_name,m.status AS member_status,CASE WHEN o.owner_uid IS NULL AND o.owner_hash=${hash} THEN 'owner' WHEN m.id IS NOT NULL THEN 'participant' ELSE 'guest' END AS role FROM waitly_outcomes o LEFT JOIN waitly_participants m ON m.outcome_id=o.id AND m.token_hash=${hash} WHERE (o.owner_uid IS NULL AND o.owner_hash=${hash}) OR (o.completion_rule='single' AND o.guest_hash=${hash}) OR m.id IS NOT NULL`;
  if(!rows.length)return reply({error:'Link not found'},404);
  const {share_ciphertext,...row}=rows[0];
  const projectRows=await sql`SELECT accepted_at,finalized_at,issue_text,issue_opened_at FROM waitly_tracked_projects WHERE outcome_id=${row.id}`;const project=projectRows[0]||null;
  const baseActions=row.role==='participant'?groupActions(row.status,row.member_status):allowed(row.mode,row.role,row.status);
  const [fileRequestRow]=await sql`SELECT EXISTS(SELECT 1 FROM waitly_file_requests WHERE outcome_id=${row.id}) AS required`;
  const required=!!fileRequestRow?.required;
  const fileRows=(required||project)?await sql`SELECT f.id,f.filename,f.media_type,f.byte_size,f.milestone_position,f.created_at,p.name AS member_name FROM waitly_files f LEFT JOIN waitly_participants p ON p.id=f.member_id WHERE f.outcome_id=${row.id} AND f.state='ready' AND (${row.role}='owner' OR (${row.role}='guest' AND f.member_id IS NULL) OR f.member_id=${row.member_id}::uuid) ORDER BY f.created_at,f.id`:[];
  const actions=project?baseActions.filter(s=>s==='declined'||s==='cancelled'):required&&row.role!=='owner'&&!fileRows.length?baseActions.filter(s=>s!=='completed'):baseActions;
  if(['track','manage_track'].includes(b.action)){
   if(!project||(!managed&&row.role!=='guest'))return reply({error:'Tracked request not found'},404);
   let v;try{v=trackingAction(b)}catch(e){return reply({error:e.message},400)}
   const result=await sql`SELECT waitly_tracking_update(${row.id}::uuid,${managed?creator.uid:null}::text,${managed?null:hash}::text,${v.kind}::text,${v.position}::integer,${v.note}::text) AS ok`;
   if(!result[0]?.ok)return reply({error:'This update is not permitted or the activity changed. Refresh and try again.'},409);return reply({ok:true});
  }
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
  let tracking=null;if(project){const items=await sql`SELECT position,title,state,note,updated_at FROM waitly_milestones WHERE outcome_id=${row.id} ORDER BY position`;const history=await sql`SELECT id,actor,kind,position,note,created_at FROM waitly_tracking_events WHERE outcome_id=${row.id} ORDER BY id DESC LIMIT 100`;tracking={project,items,events:history}}
  return reply({outcome:row,events,actions,participants,counts,followups,shares,tracking,delivery:required||project?{required,enabled:filesEnabled(),files:fileRows}:null});
 }catch(e){if(e?.code==='23514')return reply({error:'Required submissions or acceptance are missing.'},409);if([401,403,503].includes(e?.status))return reply({error:e.message},e.status);console.error('Waitly operation failed:',e?.code||'unknown');return reply({error:'Service unavailable. Try again later.'},503)}
}
