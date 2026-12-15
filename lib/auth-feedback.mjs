// Fixed, non-sensitive error categories for the private preview. Never display
// arbitrary upstream messages or log submitted credentials, account details,
 // cookies or provider payloads.
const messages=Object.freeze({
 WAITLY_INVITE_REQUIRED:'This request reached an older registration policy. Reload the official Fultrail address and try again.',
 WAITLY_ORIGIN_REJECTED:'This request was blocked by the trusted address check. Open the official Fultrail address and try again.',
 WAITLY_AUTH_UNAVAILABLE:'Authentication is temporarily unavailable. Your existing account has not been changed.',
 WAITLY_RATE_LIMITED:'Too many attempts. Wait a minute before trying again.',
 WAITLY_INVALID_REQUEST:'The authentication request was invalid. Check your details and try again.',
 WAITLY_REQUEST_TOO_LARGE:'The authentication request was too large.',
 INVALID_EMAIL_OR_PASSWORD:'Email or password is incorrect. Use Forgot password if needed.',
 INVALID_PASSWORD:'Email or password is incorrect. Use Forgot password if needed.',
 INVALID_EMAIL:'Enter a valid email address.',
 INVALID_OTP:'Invalid or expired verification code. Request a new one.',
 OTP_EXPIRED:'Invalid or expired verification code. Request a new one.',
 EMAIL_NOT_VERIFIED:'Verify your email before signing in.',
 USER_ALREADY_EXISTS:'If you already have an account with this email, sign in or reset your password.',
 USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:'If you already have an account with this email, sign in or reset your password.',
 PASSWORD_TOO_SHORT:'Use a password of at least 12 characters.',
 PASSWORD_TOO_LONG:'Use a password of no more than 128 characters.',
 INVALID_ORIGIN:'The authentication provider rejected the request address. Use the official Fultrail address and contact the administrator if it persists.',
 TOO_MANY_REQUESTS:'Too many attempts. Try again later.'
});
export function authFailureCategory(error,statusHint){
 const codes=[error?.code,error?.error?.code,error?.data?.code,error?.body?.code,error?.response?.data?.code];
 for(const code of codes)if(typeof code==='string'&&Object.hasOwn(messages,code))return code;
 const status=Number(statusHint??error?.status??error?.statusCode??error?.response?.status);
 const message=typeof error?.message==='string'?error.message:typeof error?.error?.message==='string'?error.error.message:'';
 if(message==='This account is not invited to the private preview')return 'WAITLY_INVITE_REQUIRED';
 if(message==='Request origin not permitted')return 'WAITLY_ORIGIN_REJECTED';
 if(status===429)return 'WAITLY_RATE_LIMITED';
 if(status===503||status>=500&&status<=599)return 'WAITLY_AUTH_UNAVAILABLE';
 if(status===413)return 'WAITLY_REQUEST_TOO_LARGE';
 if(status===401)return 'AUTH_REJECTED';
 if(status===403)return 'AUTH_FORBIDDEN';
 if(status===400||status===422)return 'WAITLY_INVALID_REQUEST';
 return 'AUTH_UNKNOWN';
}
export function friendlyAuthError(error){
 const category=authFailureCategory(error);
 const message=messages[category]||(category==='AUTH_REJECTED'?'Sign-in was rejected. Check your existing credentials or use Forgot password.':category==='AUTH_FORBIDDEN'?'Authentication was refused. Verify your email and try again, or contact support if the problem continues.':'The authentication request could not be completed. Contact the administrator if it persists.');
 const reference=error?.reference??error?.error?.reference;
 return message+(typeof reference==='string'&&/^[a-f0-9]{12}$/.test(reference)?' Reference: '+reference:'');
}
export function authErrorBody(code,reference){
 if(!Object.hasOwn(messages,code)||typeof reference!=='string'||!(/^[a-f0-9]{12}$/.test(reference)))throw Error('Invalid auth error category');
 return {code,message:messages[code],reference};
}
export function configuredOriginMatchesUrl(configured,url){
 try{const expected=new URL(configured),actual=new URL(url);return expected.protocol==='https:'&&configured===expected.origin&&actual.origin===expected.origin}catch{return false}
}
