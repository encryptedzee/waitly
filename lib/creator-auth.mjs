import {cert,getApps,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {allowedPreviewEmail} from './share-vault.mjs';
class AuthError extends Error{constructor(message,status){super(message);this.status=status}}
function admin(){
 const projectId=process.env.FIREBASE_PROJECT_ID;
 const raw=process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
 if(!projectId||!raw||!process.env.WAITLY_PREVIEW_EMAILS?.trim())throw new AuthError('Creator access is not configured yet',503);
 let account;try{account=JSON.parse(raw)}catch{throw new AuthError('Creator access is not configured yet',503)}
 if(account.project_id!==projectId)throw new AuthError('Creator access is not configured yet',503);
 try{return getAuth(getApps().find(a=>a.name==='waitly-admin')||initializeApp({projectId,credential:cert(account)},'waitly-admin'))}catch{throw new AuthError('Creator access is not configured yet',503)}
}
export async function requireCreator(req){
 const bearer=req.headers.get('authorization')||'';
 if(!bearer.startsWith('Bearer ')||bearer.length>12000)throw new AuthError('Sign in to continue',401);
 const auth=admin();let decoded;
 try{decoded=await auth.verifyIdToken(bearer.slice(7),true)}catch{throw new AuthError('Your session could not be verified. Sign in again.',401)}
 if(!decoded.email_verified)throw new AuthError('Verify your email address first',403);
 if(!allowedPreviewEmail(decoded.email,process.env.WAITLY_PREVIEW_EMAILS))throw new AuthError('This account is not invited to the private preview',403);
 if(typeof decoded.uid!=='string'||!decoded.uid||decoded.uid.length>128)throw new AuthError('Invalid creator identity',401);
 return {uid:decoded.uid};
}
