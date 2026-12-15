import {neon} from '@neondatabase/serverless';
import {requireCreatorWithEmail} from '../../../lib/creator-auth.mjs';
import {limitRequest,limitActor} from '../../../lib/rate-limits.mjs';
import {polarConfigFor,polarModeFor,polarAllowedFor,polarReleased,polarProduct,polarPreflight,startPolarCheckout} from '../../../lib/polar-plus.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(req){try{
 const identity=await requireCreatorWithEmail(req);
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required'},415);
 const raw=await req.text();if(raw.length>128)return reply({error:'Invalid request'},400);
 const b=JSON.parse(raw);if(!b||Object.keys(b).some(k=>!['action','plan'].includes(k))||!['check','preflight','checkout'].includes(b.action)||!['plus','business'].includes(b.plan??'plus'))return reply({error:'Invalid request'},400);
 const sql=neon(process.env.DATABASE_URL);await limitRequest(sql,req,'payment_live');await limitActor(sql,'payment_live_owner',identity.uid);
 const plan=b.plan??'plus',mode=polarModeFor(identity.uid),cfg=polarConfigFor(identity.uid,process.env,plan);if(!cfg)return reply({mode,error:mode==='sandbox'?'Sandbox configuration is incomplete. Live checkout is disabled for your test account.':'Polar configuration is incomplete'},503);
 if(b.action==='check'){await polarProduct(cfg);return reply({mode,productVerified:true,checkoutEnabled:polarAllowedFor(identity.uid,process.env,plan)})}
 if(b.action==='preflight'){const checks=await polarPreflight(cfg,identity.uid);return reply({...checks,mode,checkoutEnabled:polarAllowedFor(identity.uid,process.env,plan),publicCheckoutEnabled:polarReleased(process.env,plan)})}
 if(!polarAllowedFor(identity.uid,process.env,plan))return reply({error:'Checkout is awaiting release verification.'},503);
 await limitActor(sql,'polar_checkout_owner',identity.uid);
 return reply({mode,url:await startPolarCheckout({...cfg,origin:identity.origin},identity)});
 }catch(e){return reply({error:[401,403,409,429,503].includes(e?.status)?e.message:'Polar billing is temporarily unavailable.'},[401,403,409,429,503].includes(e?.status)?e.status:503)}}
