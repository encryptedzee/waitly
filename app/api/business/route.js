import {neon} from '@neondatabase/serverless';
import {requireCreator} from '../../../lib/creator-auth.mjs';
import {limitRequest,limitActor} from '../../../lib/rate-limits.mjs';
import {readAccountAccess} from '../../../lib/account-access.mjs';
import {businessEnabled} from '../../../lib/business-policy.mjs';
import {businessProfileReady,validateBusinessProfile} from '../../../lib/business-profile.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function POST(req){try{
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
 const raw=await req.text();if(raw.length>12000)return reply({error:'Request too large'},413);
 let b;try{b=JSON.parse(raw)}catch{return reply({error:'Invalid request'},400)}
 if(!b||!['read','profile'].includes(b.action))return reply({error:'Invalid request'},400);
 const {uid}=await requireCreator(req),sql=neon(process.env.DATABASE_URL);
 await limitRequest(sql,req,'account');await limitActor(sql,'account_owner',uid);
 const access=await readAccountAccess(sql,uid),active=businessEnabled(access);
 if(!active){if(b.action==='read')return reply({active:false});return reply({error:'A verified Business subscription is required.'},403)}
 if(!await businessProfileReady(sql))return reply({error:'Business workspace database is not ready.'},503);
 if(b.action==='profile'){
  let profile;try{profile=validateBusinessProfile(b.profile)}catch(e){return reply({error:e.message},400)}
  const [saved]=await sql`INSERT INTO waitly_business_profiles(owner_uid,profile) VALUES(${uid},${JSON.stringify(profile)}::jsonb) ON CONFLICT(owner_uid) DO UPDATE SET profile=excluded.profile,updated_at=now() RETURNING profile`;
  return reply({profile:saved.profile});
 }
 const [p]=await sql`SELECT profile FROM waitly_business_profiles WHERE owner_uid=${uid}`;
 const campaigns=await sql`SELECT o.id,o.title,o.deadline,o.status,coalesce(s.relay,false) AS relay,coalesce(s.closed_at IS NOT NULL,false) AS closed,(SELECT count(*)::integer FROM waitly_relay_visits v WHERE v.outcome_id=o.id) AS visits,(SELECT count(*)::integer FROM waitly_relay_visits v WHERE v.outcome_id=o.id AND v.source_id IS NOT NULL) AS relayed,(SELECT count(*)::integer FROM waitly_survey_responses r WHERE r.outcome_id=o.id) AS responses FROM waitly_outcomes o JOIN waitly_presentations p ON p.outcome_id=o.id LEFT JOIN waitly_surveys s ON s.outcome_id=o.id WHERE o.owner_uid=${uid} AND p.presentation->>'kind'='affiliate' ORDER BY o.created_at DESC LIMIT 100`;
 return reply({active:true,profile:p?.profile||null,campaigns});
 }catch(e){return reply({error:[401,403,429,503].includes(e?.status)?e.message:'Business workspace is temporarily unavailable.'},[401,403,429,503].includes(e?.status)?e.status:503)}}
