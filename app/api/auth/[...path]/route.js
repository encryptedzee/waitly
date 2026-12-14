import {randomBytes} from 'node:crypto';
import {getAuth} from '../../../../lib/neon-auth-server.mjs';
import {neon} from '@neondatabase/serverless';
import {limitRequest,limitActor,rateFailureReason} from '../../../../lib/rate-limits.mjs';
import {requireSameOrigin,normalizeAuthEmail} from '../../../../lib/auth-policy.mjs';
import {authErrorBody,authFailureCategory} from '../../../../lib/auth-feedback.mjs';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const emailPaths=new Set(['sign-up/email','sign-in/email','email-otp/send-verification-otp','email-otp/verify-email','email-otp/request-password-reset','email-otp/reset-password']);
function recordFailure(reference,operation,status,category,stage,reason){
 // Only fixed operation names, status, category, stage and random reference.
 // Never log request bodies, email, passwords, OTP, cookies or provider errors.
 console.warn('waitly-auth-failure',JSON.stringify({reference,operation,status,category,stage,...(reason?{reason}:{})}));
}
async function handle(req,ctx){
 const reference=randomBytes(6).toString('hex');
 let operation='unknown',stage='configuration';
 function fail(code,status,extra={},reason){
  recordFailure(reference,operation,status,code,stage,reason);
  return Response.json(authErrorBody(code,reference),{status,headers:{'Cache-Control':'no-store',...extra}});
 }
 try{
  const path=(await ctx.params).path.join('/');
  if(emailPaths.has(path)||path==='get-session'||path==='sign-out')operation=path;
  const auth=getAuth();
  if(req.method==='GET'){if(path!=='get-session')return fail('WAITLY_INVALID_REQUEST',404)}
  else{
   stage='origin';requireSameOrigin(req,process.env.WAITLY_PREVIEW_ORIGIN);
   stage='operation';
   if(!emailPaths.has(path)&&path!=='sign-out')return fail('WAITLY_INVALID_REQUEST',404);
   if(emailPaths.has(path)){
    stage='rate_limit_request';const sql=neon(process.env.DATABASE_URL);await limitRequest(sql,req,'auth');
    stage='request';if(!req.headers.get('content-type')?.includes('application/json'))return fail('WAITLY_INVALID_REQUEST',400);
    let data;try{const raw=await req.clone().text();if(raw.length>8192)return fail('WAITLY_REQUEST_TOO_LARGE',413);data=JSON.parse(raw)}catch{return fail('WAITLY_INVALID_REQUEST',400)}
    const email=normalizeAuthEmail(data?.email);
    if(!email)return fail('INVALID_EMAIL',400);
    stage='rate_limit_actor';await limitActor(sql,'auth_email',email);
   }
  }
  stage='provider';
  const response=await auth.handler()[req.method](req,ctx);
  if(!response.ok){let error=null;try{error=await response.clone().json()}catch{}recordFailure(reference,operation,response.status,authFailureCategory(error,response.status),stage)}
  // Preserve the provider's cookie headers and response body.
  return response;
 }catch(e){
  if(e?.status===429)return fail('WAITLY_RATE_LIMITED',429,{'Retry-After':String(e.retryAfter||60)});
  return fail(stage==='origin'&&e?.status===403?'WAITLY_ORIGIN_REJECTED':'WAITLY_AUTH_UNAVAILABLE',stage==='origin'&&e?.status===403?403:503,{},stage==='rate_limit_request'||stage==='rate_limit_actor'?rateFailureReason(e):undefined);
 }
}
export const GET=handle;
export const POST=handle;
