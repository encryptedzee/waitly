import {mayPublishResearch} from './plus-policy.mjs';

// Presentation follows verified access. It cannot grant a capability,
// change the active plan, initiate billing, or modify a creation route.
const profiles=Object.freeze({
 neutral:Object.freeze({id:'neutral',label:'',heading:'Your workspace',shortcut:null}),
 free:Object.freeze({id:'free',label:'Free',heading:'Your workspace',shortcut:Object.freeze({label:'Browse templates',href:'#templates',icon:'file'})}),
 plus:Object.freeze({id:'plus',label:'Plus',heading:'Your Plus workspace',description:'Collect insights and keep your everyday work moving.',shortcut:Object.freeze({label:'Create a survey',href:'#services/survey',icon:'chart'})}),
 business:Object.freeze({id:'business',label:'Business',heading:'Your business',description:'Manage campaigns, collect insights and keep work moving.',shortcut:Object.freeze({label:'Create a campaign',href:'#services/affiliate',icon:'request'})}),
 legacy:Object.freeze({id:'legacy',label:'Legacy Pro',heading:'Your workspace',shortcut:Object.freeze({label:'Browse templates',href:'#templates',icon:'file'})})
});
export function workspacePresentation(access,verified=false,now=Date.now()){
 if(!verified||access?.status!=='active')return profiles.neutral;
 if(access.plan==='free')return profiles.free;
 if(mayPublishResearch(access,now))return profiles[access.plan];
 if(access.plan==='pro'&&access.subscriptionStatus==='active'&&Number.isFinite(now)&&Date.parse(access.expiresAt)>now)return profiles.legacy;
 return profiles.neutral;
}
