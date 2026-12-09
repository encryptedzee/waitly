import {allowedPreviewEmail} from './share-vault.mjs';
export const authError=(message,status)=>Object.assign(new Error(message),{status});
export function requireSameOrigin(req,origin){
 if(!origin||req.headers.get('origin')!==origin||req.headers.get('sec-fetch-site')==='cross-site')throw authError('Request origin not permitted',403);
}
export function creatorIdentity(user,allowlist){
 if(!user||typeof user.id!=='string'||!user.id||user.id.length>120)throw authError('Sign in to continue',401);
 if(user.emailVerified!==true)throw authError('Verify your email address first',403);
 if(!allowedPreviewEmail(user.email,allowlist))throw authError('This account is not invited to the private preview',403);
 return {uid:'neon:'+user.id};
}
