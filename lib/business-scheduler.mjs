import {planBillingActive} from './plans.mjs';
import {billingReceiptImportReleased} from './billing-policy.mjs';
import {autopilotReleased} from './autopilot-policy.mjs';
import {connectReleased} from './connect-payload.mjs';
import {releaseGates} from './access-policy.mjs';
import {nativeWorkerReleased} from './native-autopilot.mjs';
import {runCatalogRefresh} from './catalog-worker.mjs';
import {runNativeMonitor} from './native-autopilot-worker.mjs';
// Explicit deployment-time release, in addition to SQL and feature gates.
export const businessSchedulerReleased=false;
export function schedulerFlags(){return {billing:planBillingActive&&billingReceiptImportReleased,webhook:autopilotReleased&&connectReleased&&releaseGates.billing&&releaseGates.organizations&&releaseGates.connections&&releaseGates.autopilot&&releaseGates.businessMonitoring,native:nativeWorkerReleased()}}
export async function runBusinessTick(sql,{flags=schedulerFlags(),shopify=null,ga=null,catalog=runCatalogRefresh,native=runNativeMonitor,clock=Date.now}={}){
 const started=clock();const out={status:'completed',billing:'disabled',catalog:'disabled',webhook:'disabled',native:'disabled'};
 const [gate]=await sql`SELECT waitly_scheduler_enabled() AS enabled`;
 if(!gate?.enabled)return {...out,status:'disabled'};
 async function stage(name,fn){try{out[name]=await fn()}catch{out[name]='failed'}}
 if(flags.billing)await stage('billing',async()=>{const [r]=await sql`SELECT waitly_sync_due_billing_batch() AS result`;return r?.result?.failed>0?'failed':r?.result?.status==='completed'?'completed':'disabled'});
 if(flags.native){
  if(!shopify||!ga){out.catalog='unconfigured';out.native='unconfigured'}
  else if(clock()-started<10000)await stage('catalog',async()=>(await catalog(sql,shopify)).status);
  else out.catalog='deferred';
 }
 if(flags.webhook) {
  if(clock()-started<30000)await stage('webhook',async()=>{const [r]=await sql`SELECT waitly_run_monitor_batch() AS result`;return r?.result?.failed>0?'failed':r?.result?.enabled?'completed':'disabled'});
  else out.webhook='deferred';
 }
 // Leave sufficient room for three bounded Google requests; never start
 // additional work near the function deadline.
 if(flags.native&&shopify&&ga){
  if(clock()-started<30000)await stage('native',async()=>(await native(sql,ga)).status);
  else out.native='deferred';
 }
 if(Object.values(out).some(v=>['failed','unavailable','unconfigured'].includes(v)))out.status='degraded';
 return out;
}
