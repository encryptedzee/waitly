import {configuredOriginMatchesUrl} from './auth-feedback.mjs';
export const authError=(message,status)=>Object.assign(new Error(message),{status});
export function requireSameOrigin(req,origin){
 if(!origin||req.headers.get('origin')!==origin||req.headers.get('sec-fetch-site')==='cross-site')throw authError('Request origin not permitted',403);
}
// Registration is open to any valid email. Neon still validates addresses,
// owns authentication, and must confirm email ownership before creator access.
export function normalizeAuthEmail(email){
 if(typeof email!=='string'||email.length>254)return null;
 const value=email.trim().toLowerCase();
 const parts=value.split('@');
 if(parts.length!==2||!parts[0]||parts[0].length>64||!parts[1]||/[\s\u0000-\u001f\u007f]/u.test(value))return null;
 return value;
}
export function creatorIdentity(user){
 if(!user||typeof user.id!=='string'||!user.id||user.id.length>120)throw authError('Sign in to continue',401);
 if(user.emailVerified!==true)throw authError('Verify your email address first',403);
 if(!normalizeAuthEmail(user.email))throw authError('Verify your email address first',403);
 return {uid:'neon:'+user.id};
}

// The extra canonical origin is opt-in and production-only. A request must
// actually target one of these configured origins, not merely claim it in
// Origin or forwarded headers. Preview never inherits the public origin.
export function applicationOriginForUrl(url,env=process.env){
 const candidates=[env.WAITLY_PREVIEW_ORIGIN];
 if(env.VERCEL_ENV==='production')candidates.push(env.WAITLY_PUBLIC_ORIGIN);
 return candidates.find(origin=>configuredOriginMatchesUrl(origin,url))||null;
}
export function requireApplicationOrigin(req,env=process.env){
 const origin=applicationOriginForUrl(req.url,env);
 requireSameOrigin(req,origin);
 return origin;
}
