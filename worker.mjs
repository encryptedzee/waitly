// OpenNext generates this handler during cf:build. Keep all HTTP traffic on it.
import handler from './.open-next/worker.js';
import {runCloudflareFollowups} from './lib/cloudflare-followups.mjs';

export default {
 fetch:handler.fetch,
 async scheduled(controller,env,ctx){
  try{
   const status=await runCloudflareFollowups(controller,env,request=>handler.fetch(request,env,ctx));
   console.info('fultrail-followups',status);
  }catch{
   console.error('fultrail-followups failed');
   throw Error('Fultrail follow-up job failed');
  }
 }
};
