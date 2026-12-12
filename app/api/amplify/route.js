import {neon} from '@neondatabase/serverless';
import {randomUUID} from 'node:crypto';
import {requireCreator} from '../../../lib/creator-auth.mjs';
import {limitRequest,limitActor} from '../../../lib/rate-limits.mjs';
import {readBoundedBody,parseJSONBytes} from '../../../lib/connect-security.mjs';
import {amplifyRequest,amplifyChannelLimit} from '../../../lib/amplify-policy.mjs';
import {openShares} from '../../../lib/share-vault.mjs';
import {validToken,digest} from '../../../lib/outcomes.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function POST(req){try{
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
 let b;try{b=amplifyRequest(parseJSONBytes(await readBoundedBody(req,2048)))}catch(e){return reply({error:'Invalid Amplify request'},e.status||400)}
 const {uid}=await requireCreator(req),sql=neon(process.env.DATABASE_URL);
 await limitRequest(sql,req,'amplify');await limitActor(sql,'amplify_owner',uid);
 const [schema]=await sql`SELECT to_regprocedure('public.waitly_amplify_report(text,uuid)') IS NOT NULL AS ready`;
 if(!schema?.ready)return reply({error:'Amplify is not available in this environment yet.'},503);
 if(b.action==='list'){const [r]=await sql`SELECT waitly_amplify_list(${uid}) AS campaigns`;return reply({campaigns:r.campaigns,channelLimit:amplifyChannelLimit})}
 if(b.action==='report'){const [r]=await sql`SELECT waitly_amplify_report(${uid},${b.id}::uuid) AS report`;return r?.report?reply({report:r.report}):reply({error:'Campaign not found'},404)}
 if(b.action==='share'){
  const [r]=await sql`SELECT o.share_ciphertext,o.guest_hash FROM waitly_outcomes o JOIN waitly_surveys s ON s.outcome_id=o.id JOIN waitly_amplify_channels c ON c.outcome_id=o.id WHERE o.id=${b.id}::uuid AND o.owner_uid=${uid} AND o.mode='request' AND o.completion_rule='single' AND o.status IN ('pending','in_progress') AND o.deadline>clock_timestamp() AND s.relay AND s.outreach_enabled AND s.closed_at IS NULL AND c.id=${b.channelId}::uuid AND c.active`;
  if(!r?.share_ciphertext)return reply({error:'Channel or reusable share link unavailable'},404);
  const shares=openShares(r.share_ciphertext,process.env.WAITLY_LINK_KEY,uid,b.id);
  if(!validToken(shares?.guest)||digest(shares.guest)!==r.guest_hash.trim())return reply({error:'Reusable share link unavailable'},409);
  return reply({fragment:'#o='+shares.guest+'&r='+b.channelId.toLowerCase()});
 }
 const [r]=await sql`SELECT waitly_amplify_change(${uid},${b.id}::uuid,${b.action},${b.action==='create'?randomUUID():b.channelId}::uuid,${b.label||null},${b.kind||null}) AS result`;
 return r?.result==='saved'?reply({ok:true}):reply({error:r?.result==='limit'?'Channel limit reached.':r?.result==='closed'?'Enable measured outreach on an open collection first.':'Campaign or channel unavailable.'},r?.result==='not_found'?404:r?.result==='invalid'?400:409);
 }catch(e){if([401,403,413,429,503].includes(e?.status))return reply({error:e.message},e.status);return reply({error:'Amplify service unavailable'},503)}}
