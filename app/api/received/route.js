import {neon} from '@neondatabase/serverless';
import {limitRequest,limitActor} from '../../../lib/rate-limits.mjs';
import {randomUUID} from 'node:crypto';
import {requireCreator} from '../../../lib/creator-auth.mjs';
import {sealShares,openShares,isOutcomeId} from '../../../lib/share-vault.mjs';
import {digest,validToken} from '../../../lib/outcomes.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
export async function POST(req){try{
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
 const raw=await req.text();if(raw.length>4096)return reply({error:'Request too large'},413);
 let b;try{b=JSON.parse(raw)}catch{return reply({error:'Invalid request'},400)}
 if(!b||typeof b!=='object')return reply({error:'Invalid request'},400);
 const sql=neon(process.env.DATABASE_URL);await limitRequest(sql,req,'received');const {uid}=await requireCreator(req);await limitActor(sql,'received_owner',uid);
 if(b.action==='list'){const items=await sql`SELECT s.id,o.title,o.deadline,o.status,p.name AS member_name,p.status AS member_status FROM waitly_received s JOIN waitly_outcomes o ON o.id=s.outcome_id LEFT JOIN waitly_participants p ON p.outcome_id=o.id AND p.token_hash=s.token_hash WHERE s.user_uid=${uid} AND ((o.completion_rule='single' AND o.guest_hash=s.token_hash) OR p.id IS NOT NULL) ORDER BY s.created_at DESC,s.id DESC LIMIT 100`;return reply({items})}
 if(b.action==='save'){
  if(!validToken(b.token))return reply({error:'Link not found'},404);const hash=digest(b.token),id=randomUUID();
  const encrypted=sealShares({token:b.token},process.env.WAITLY_LINK_KEY,uid,id);
  const rows=await sql`WITH valid AS (SELECT o.id FROM waitly_outcomes o WHERE (o.completion_rule='single' AND o.guest_hash=${hash}) OR EXISTS(SELECT 1 FROM waitly_participants p WHERE p.outcome_id=o.id AND p.token_hash=${hash})), saved AS (INSERT INTO waitly_received(id,user_uid,outcome_id,token_hash,encrypted_token) SELECT ${id}::uuid,${uid},valid.id,${hash},${encrypted} FROM valid WHERE (SELECT count(*) FROM waitly_received WHERE user_uid=${uid})<100 ON CONFLICT(user_uid,token_hash) DO NOTHING RETURNING id) SELECT EXISTS(SELECT 1 FROM valid) AS valid,EXISTS(SELECT 1 FROM saved) OR EXISTS(SELECT 1 FROM waitly_received WHERE user_uid=${uid} AND token_hash=${hash}) AS saved`;
  if(!rows[0]?.valid)return reply({error:'Link not found'},404);if(!rows[0]?.saved)return reply({error:'Saved workspace limit reached. Remove an old saved link first.'},409);return reply({ok:true});
 }
 if(!isOutcomeId(b.id))return reply({error:'Saved request not found'},404);
 if(b.action==='remove'){await sql`DELETE FROM waitly_received WHERE id=${b.id}::uuid AND user_uid=${uid}`;return reply({ok:true})}
 if(b.action==='open'){const rows=await sql`SELECT s.id,s.encrypted_token,s.token_hash FROM waitly_received s JOIN waitly_outcomes o ON o.id=s.outcome_id WHERE s.id=${b.id}::uuid AND s.user_uid=${uid} AND ((o.completion_rule='single' AND o.guest_hash=s.token_hash) OR EXISTS(SELECT 1 FROM waitly_participants p WHERE p.outcome_id=o.id AND p.token_hash=s.token_hash))`;if(!rows.length)return reply({error:'Saved request not found'},404);const {token}=openShares(rows[0].encrypted_token,process.env.WAITLY_LINK_KEY,uid,rows[0].id);if(!validToken(token)||digest(token)!==rows[0].token_hash.trim())return reply({error:'Saved request unavailable'},409);return reply({token})}
 return reply({error:'Unknown action'},400)
 }catch(e){if(e?.status===429)return Response.json({error:e.message},{status:429,headers:{'Cache-Control':'no-store','Retry-After':String(e.retryAfter)}});if([401,403,503].includes(e?.status))return reply({error:e.message},e.status);console.error('Waitly received operation failed:',e?.code||'unknown');return reply({error:'Saved requests temporarily unavailable'},503)}}
