// Cloudflare scheduler is opt-in; the existing authenticated route owns database work.
export const followupCron='0 9 * * *';
export function followupSchedulerMode(env={}){
 const value=env.WAITLY_FOLLOWUP_SCHEDULER;
 return value===undefined||value===''?'legacy':value==='cloudflare'?'cloudflare':'disabled';
}
export function followupConfigIssue(env={}){
 if(followupSchedulerMode(env)!=='cloudflare')return 'SCHEDULER_NOT_ENABLED';
 const secret=env.CRON_SECRET;
 if(typeof secret!=='string'||secret.length<32)return 'CRON_SECRET_MISSING_OR_SHORT';
 if(/\s/.test(secret))return 'CRON_SECRET_WHITESPACE';
 if(!/^[\x21-\x7e]+$/.test(secret))return 'CRON_SECRET_INVALID_CHARACTERS';
 try{
  const url=new URL(env.WAITLY_PREVIEW_ORIGIN);
  if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)return 'ORIGIN_INVALID';
  return null;
 }catch{return 'ORIGIN_INVALID'}
}
function cronConfig(env){
 if(followupConfigIssue(env))return null;
 return {origin:new URL(env.WAITLY_PREVIEW_ORIGIN).origin,secret:env.CRON_SECRET};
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
