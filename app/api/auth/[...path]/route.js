import {getAuth} from '../../../../lib/neon-auth-server.mjs';
import {requireSameOrigin} from '../../../../lib/auth-policy.mjs';
import {allowedPreviewEmail} from '../../../../lib/share-vault.mjs';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const emailPaths=new Set(['sign-up/email','sign-in/email','email-otp/send-verification-otp','email-otp/verify-email','email-otp/request-password-reset','email-otp/reset-password']);
const fail=(error,status)=>Response.json({error:{message:error},message:error},{status,headers:{'Cache-Control':'no-store'}});
async function handle(req,ctx){
 try{
  const path=(await ctx.params).path.join('/');const auth=getAuth();
  if(req.method==='GET'){if(path!=='get-session')return fail('Not found',404)}
  else{
   requireSameOrigin(req,process.env.WAITLY_PREVIEW_ORIGIN);
   if(!emailPaths.has(path)&&path!=='sign-out')return fail('Not found',404);
   if(emailPaths.has(path)){
    if(!req.headers.get('content-type')?.includes('application/json'))return fail('Invalid request',400);
    let data;try{data=await req.clone().json()}catch{return fail('Invalid request',400)}
    if(!allowedPreviewEmail(data?.email,process.env.WAITLY_PREVIEW_EMAILS))return fail('This account is not invited to the private preview',403);
   }
  }
  return await auth.handler()[req.method](req,ctx);
 }catch(e){return fail(e.status===403?'Request origin not permitted':'Authentication temporarily unavailable',e.status===403?403:503)}
}
export const GET=handle;
export const POST=handle;
