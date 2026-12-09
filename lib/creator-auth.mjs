import {getAuth} from './neon-auth-server.mjs';
import {authError,requireSameOrigin,creatorIdentity} from './auth-policy.mjs';
export async function requireCreator(req){
 const auth=getAuth();requireSameOrigin(req,process.env.WAITLY_PREVIEW_ORIGIN);
 let result;try{result=await auth.getSession({query:{disableCookieCache:'true'}})}catch{throw authError('Your session could not be verified. Sign in again.',401)}
 if(result.error)throw authError('Your session could not be verified. Sign in again.',401);
 return creatorIdentity(result.data?.user,process.env.WAITLY_PREVIEW_EMAILS);
}
