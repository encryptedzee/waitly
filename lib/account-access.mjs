import 'server-only';
import {resolveAccountAccess} from './access-policy.mjs';
// uid is obtained from requireCreator, never from a request body.
// No application endpoint creates a verified subscription. Billing is not launched.
export async function readAccountAccess(sql,uid){
 if(typeof uid!=='string'||!uid.startsWith('neon:')||uid.length>125)throw Object.assign(Error('Sign in to continue'),{status:401});
 const [record]=await sql`SELECT plan,status,valid_from,expires_at,verified_at,billing_reference FROM waitly_account_subscriptions WHERE owner_uid=${uid}`;
 return resolveAccountAccess(record||null);
}
