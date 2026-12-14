import 'server-only';
import {polarConfig,polarAllowedFor,readPolarPlus} from './polar-plus.mjs';
import {resolveAccountAccess} from './access-policy.mjs';
import {billingReceiptImportReleased} from './billing-policy.mjs';
import {planBillingActive} from './plans.mjs';
// uid is obtained from requireCreator, never from a request body.
// No application endpoint creates a verified subscription. Billing is not launched.
export async function readAccountAccess(sql,uid){
 if(typeof uid!=='string'||!uid.startsWith('neon:')||uid.length>125)throw Object.assign(Error('Sign in to continue'),{status:401});
 if(planBillingActive&&billingReceiptImportReleased){const [schema]=await sql`SELECT to_regprocedure('public.waitly_sync_billing(text)') IS NOT NULL AS ready`;if(!schema?.ready)throw Object.assign(Error('Billing synchronization unavailable'),{status:503});await sql`SELECT waitly_sync_billing(${uid})`;}
 for(const plan of ['business','plus'])if(polarAllowedFor(uid,process.env,plan)){try{const paid=await readPolarPlus(polarConfig(process.env,plan),uid);if(paid){const access=resolveAccountAccess(paid,{billing:true});return {...access,workspace:'free'};}}catch{/* Never grant paid access on provider failure. */}}
 const [record]=await sql`SELECT plan,status,valid_from,expires_at,verified_at,billing_reference FROM waitly_account_subscriptions WHERE owner_uid=${uid}`;
 return resolveAccountAccess(record||null);
}
