import 'server-only';
import {billingHistoryRecord} from './billing-policy.mjs';
export async function readBillingHistory(sql,uid){
 const [schema]=await sql`SELECT to_regprocedure('public.waitly_billing_history(text)') IS NOT NULL AS ready`;
 if(!schema?.ready)return null;
 const [row]=await sql`SELECT waitly_billing_history(${uid}) AS history`;
 return billingHistoryRecord(row?.history);
}
