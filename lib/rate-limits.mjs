import {createHmac} from 'node:crypto';
import {isIP} from 'node:net';
const requestPolicies={outcomes:[800,120],link_messages:[800,120],files:[120,24],received:[300,60],notices:[300,60],push:[200,40],auth:[180,24],composer:[80,12],relay:[240,45],account:[300,60],connect:[120,30],connect_webhook:[600,120],autopilot:[120,30],team:[120,30],amplify:[120,30],shopify:[100,20],analytics:[100,20],native_mapping:[100,20],native_monitor:[100,20],assistant:[80,20],payment_test:[60,15],payment_test_webhook:[120,60],payment_live:[60,15]};
const actorPolicies={polar_checkout_owner:[1,60],create:[20,3600],link_message_send:[20,60],link_message_read:[90,60],manage:[120,60],recipient_read:[180,60],recipient_update:[90,60],upload:[8,60],download:[30,60],received_owner:[60,60],notices_owner:[60,60],push_owner:[40,60],auth_email:[8,60],compose_owner:[20,60],ai_owner:[8,3600],ai_global:[30,3600],relay_guest:[100,60],account_owner:[30,60],connect_owner:[30,60],connect_sender:[120,60],autopilot_owner:[30,60],team_owner:[30,60],amplify_owner:[30,60],shopify_owner:[10,60],shopify_global:[30,60],analytics_owner:[12,60],native_mapping_owner:[12,60],native_monitor_owner:[20,60],assistant_owner:[20,60],payment_test_owner:[15,60],payment_live_owner:[15,60],payment_live_provider_owner:[6,3600],payment_live_provider_global:[30,3600],payment_test_provider_owner:[6,3600],payment_test_provider_global:[30,3600],ai_reconcile_owner:[4,3600],ai_reconcile_global:[30,3600],analytics_provider_owner:[10,3600],analytics_provider_global:[60,3600]};
// Fixed diagnostic codes only; never attach the key, request, actor or provider error.
const rateUnavailable=code=>Object.assign(Error('Service temporarily unavailable'),{status:503,code});
export function rateKey(scope,subject,env=process.env){
 const key=env.WAITLY_LINK_KEY;
 if(typeof key!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(key))throw rateUnavailable('RATE_KEY_INVALID');
 try{return createHmac('sha256',Buffer.from(key,'base64url')).update(JSON.stringify(['waitly-rate-v1',scope,subject])).digest('hex')}
 catch{throw rateUnavailable('RATE_HMAC_FAILED')}
}
// This probe performs local HMAC only and does not consume a database rate bucket.
export function rateLimiterReady(env=process.env){try{return /^[a-f0-9]{64}$/.test(rateKey('readiness','probe',env))}catch{return false}}
export function rateFailureReason(error){
 switch(error?.code){
  case 'RATE_KEY_INVALID':return 'key_missing_or_invalid';
  case 'RATE_HMAC_FAILED':return 'hmac_failed';
  case 'RATE_DB_FAILED':return 'database_query_failed';
  default:return 'unclassified';
 }
}
export function clientSubject(req,env=process.env){
 // Vercel supplies this header; never use caller-controlled forwarding headers in local mode.
 const ip=env.VERCEL==='1'?req.headers.get('x-vercel-forwarded-for')?.trim():null;
 return ip&&isIP(ip)?ip.toLowerCase():'shared';
}
function throttle(seconds){return Object.assign(Error('Too many requests. Please try again shortly.'),{status:429,retryAfter:seconds})}
export async function limitRequest(sql,req,area,env=process.env){
 const policy=requestPolicies[area];if(!policy)throw Error('Unknown rate policy');
 const globalScope=area+'_global',ipScope=area+'_ip',g=rateKey(globalScope,'all',env),ip=rateKey(ipScope,clientSubject(req,env),env);
 let row;try{[row]=await sql`SELECT CASE WHEN waitly_take_rate(${globalScope},${g},${policy[0]},60) THEN waitly_take_rate(${ipScope},${ip},${policy[1]},60) ELSE false END AS allowed`}catch{throw rateUnavailable('RATE_DB_FAILED')}
 if(row?.allowed!==true)throw throttle(60);
}
export async function limitActor(sql,scope,subject,env=process.env){
 const p=actorPolicies[scope];if(!p||typeof subject!=='string'||!subject)throw Error('Unknown actor rate policy');
 const k=rateKey(scope,subject,env);
 let row;try{[row]=await sql`SELECT waitly_take_rate(${scope},${k},${p[0]},${p[1]}) AS allowed`}catch{throw rateUnavailable('RATE_DB_FAILED')}
 if(row?.allowed!==true)throw throttle(p[1]);
}
