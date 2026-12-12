import {getAuth} from './neon-auth-server.mjs';
import {authError,requireSameOrigin,creatorIdentity} from './auth-policy.mjs';
export async function requireCreatorWithEmail(req){
 const auth=getAuth();requireSameOrigin(req,process.env.WAITLY_PREVIEW_ORIGIN);
 let result;try{result=await auth.getSession({query:{disableCookieCache:'true'}})}catch{throw authError('Your session could not be verified. Sign in again.',401)}
 if(result.error)throw authError('Your session could not be verified. Sign in again.',401);
 const identity=creatorIdentity(result.data?.user,process.env.WAITLY_PREVIEW_EMAILS);return {...identity,email:result.data.user.email.trim().toLowerCase()};
}

export async function requireCreator(req){const {uid}=await requireCreatorWithEmail(req);return {uid}}
