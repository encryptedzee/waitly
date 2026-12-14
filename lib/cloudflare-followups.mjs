// Cloudflare scheduler is opt-in; the existing authenticated route owns database work.
export const followupCron='0 9 * * *';
export function followupSchedulerMode(env={}){
 const value=env.WAITLY_FOLLOWUP_SCHEDULER;
 return value===undefined||value===''?'legacy':value==='cloudflare'?'cloudflare':'disabled';
}
function cronConfig(env){
 const secret=env.CRON_SECRET;
 if(typeof secret!=='string'||secret.length<32||/\s/.test(secret))return null;
 try{
  const url=new URL(env.WAITLY_PREVIEW_ORIGIN);
  if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)return null;
  return {origin:url.origin,secret};
 }catch{return null}
}
export function cloudflareFollowupsReady(env={}){
 return followupSchedulerMode(env)==='cloudflare'&&Boolean(cronConfig(env));
}
export async function runCloudflareFollowups(controller,env,dispatch){
 if(controller?.cron!==followupCron||followupSchedulerMode(env)!=='cloudflare')return 'disabled';
 const config=cronConfig(env);
 if(!config)throw Error('Follow-up scheduler configuration invalid');
 try{
  const response=await dispatch(new Request(config.origin+'/api/cron/follow-ups',{method:'GET',headers:{authorization:'Bearer '+config.secret},redirect:'manual'}));
  if(!response.ok)throw Error('Follow-up endpoint unavailable');
  const report=await response.json();
  if(!report||!Object.hasOwn(report,'queued'))throw Error('Follow-up response invalid');
  return 'completed';
 }catch{throw Error('Follow-up scheduler execution failed')}
}
