import {createNeonAuth} from '@neondatabase/auth/next/server';
let auth;
export function getAuth(){
 const baseUrl=process.env.NEON_AUTH_BASE_URL,secret=process.env.NEON_AUTH_COOKIE_SECRET;
 if(!baseUrl||!secret||secret.length<32||!process.env.WAITLY_PREVIEW_EMAILS?.trim()||!process.env.WAITLY_PREVIEW_ORIGIN)throw Object.assign(new Error('Creator access is not configured yet'),{status:503});
 if(!auth)auth=createNeonAuth({baseUrl,cookies:{secret}});
 return auth;
}
