import {neon} from '@neondatabase/serverless';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {requireCreatorWithEmail} from '../../../lib/creator-auth.mjs';
import {readBoundedBody,parseJSONBytes} from '../../../lib/connect-security.mjs';
import {rateKey,limitRequest,limitActor} from '../../../lib/rate-limits.mjs';
import {teamRequest,teamReleased} from '../../../lib/team-policy.mjs';
import {readAccountAccess} from '../../../lib/account-access.mjs';
import {mayUseOrganization} from '../../../lib/access-policy.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const hash=x=>createHash('sha256').update(x).digest('hex');
const status=x=>x==='not_found'?404:x==='forbidden'||x==='disabled'?403:x==='invalid'?400:409;
export async function POST(req){try{
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
 let b;try{b=teamRequest(parseJSONBytes(await readBoundedBody(req,4096)))}catch(e){return reply({error:'Invalid team request'},e.status||400)}
 const {uid,email}=await requireCreatorWithEmail(req),sql=neon(process.env.DATABASE_URL);
 await limitRequest(sql,req,'team');await limitActor(sql,'team_owner',uid);
 const [schema]=await sql`SELECT to_regclass('public.waitly_teams') IS NOT NULL AS ready`;
 if(!schema?.ready)return reply({error:'Team workspace is not released.'},503);
 if(b.action==='list'){
  const teams=await sql`SELECT t.id,t.name,m.role FROM waitly_team_members m JOIN waitly_teams t ON t.id=m.team_id WHERE m.uid=${uid} ORDER BY t.created_at LIMIT 11`;
  let canCreate=false;if(teamReleased&&mayUseOrganization(await readAccountAccess(sql,uid))){const [r]=await sql`SELECT waitly_team_allowed(${uid}) AS allowed`;canCreate=r?.allowed===true}
  return reply({teams,canCreate,released:teamReleased});
 }
 if(b.action==='detail'){const [r]=await sql`SELECT waitly_team_detail(${uid},${b.teamId}::uuid) AS detail`;return r?.detail?reply({team:r.detail}):reply({error:'Team unavailable'},404)}
 if(!teamReleased&&!['remove','revoke_invite'].includes(b.action))return reply({error:'Team workspace is not released.'},403);
 let result,code;
 if(b.action==='create'){
  if(!mayUseOrganization(await readAccountAccess(sql,uid)))return reply({error:'Business access required'},403);
  const [r]=await sql`SELECT waitly_create_team(${uid},${randomUUID()}::uuid,${b.name},${b.displayName}) AS result`;result=r?.result;
 }else if(b.action==='accept'){
  const [r]=await sql`SELECT waitly_accept_team(${uid},${rateKey('team-invite-email',email)},${hash(b.code)},${b.displayName}) AS result`;result=r?.result;
 }else{
  const {action,teamId,...data}=b;
  if(action==='invite'){code=randomBytes(32).toString('base64url');data.id=randomUUID();data.tokenHash=hash(code);data.emailHash=rateKey('team-invite-email',b.email.trim().toLowerCase());delete data.email}
  if(action==='task')data.id=randomUUID();
  const [r]=await sql`SELECT waitly_team_mutate(${uid},${teamId}::uuid,${action},${JSON.stringify(data)}::jsonb) AS result`;result=r?.result;
 }
 return ['created','saved'].includes(result)?reply({ok:true,...(code?{invitationCode:code,expiresInHours:48}:{})}):reply({error:'Team operation unavailable: '+(['not_found','forbidden','disabled','invalid','conflict','limit'].includes(result)?result:'unknown')},status(result));
 }catch(e){if([401,403,429,503].includes(e?.status))return reply({error:e.message},e.status);return reply({error:'Team service unavailable'},503)}}
