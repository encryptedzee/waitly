import {neon} from '@neondatabase/serverless';
import {limitRequest,limitActor} from '../../../lib/rate-limits.mjs';
import {requireSameOrigin} from '../../../lib/auth-policy.mjs';
import {digest,validToken} from '../../../lib/outcomes.mjs';
import {validResponseKey} from '../../../lib/surveys.mjs';
import {validRelayCode} from '../../../lib/relay.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(body,status=200,headers={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer',...headers}});
export async function POST(req){
 try{requireSameOrigin(req,process.env.WAITLY_PREVIEW_ORIGIN);if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
 const raw=await req.text();if(raw.length>2048)return reply({error:'Request too large'},413);let b;try{b=JSON.parse(raw)}catch{return reply({error:'Invalid request'},400)}
 if(!b||!['visit','share','pass','reset'].includes(b.action)||!validToken(b.token)||!validResponseKey(b.key)||(b.source!=null&&!validRelayCode(b.source)))return reply({error:'Invalid Relay request'},400);
 if(!process.env.DATABASE_URL)return reply({error:'Relay unavailable'},503);
 const sql=neon(process.env.DATABASE_URL);await limitRequest(sql,req,'relay');const hash=digest(b.token);await limitActor(sql,'relay_guest',hash);
 const [row]=await sql`SELECT waitly_record_relay(${hash},${digest(b.key)},${b.source||null}::uuid,${b.action}) AS result`;
 if(row?.result?.status!=='ok')return reply({error:row?.result?.status==='limit'?'Outreach measurement limit reached. You can still respond.':'This outreach is not accepting Relay activity.'},409);
 return reply({code:row.result.code||null,passed:row.result.passed===true})
 }catch(e){if(e?.status===429)return reply({error:e.message},429,{'Retry-After':String(e.retryAfter)});if([403,503].includes(e?.status))return reply({error:e.message},e.status);console.error('Relay operation failed:',e?.code||'unknown');return reply({error:'Relay temporarily unavailable. You can still respond.'},503)}
}
