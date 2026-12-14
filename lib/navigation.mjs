import {businessEnabled} from './business-policy.mjs';
export const workspaceTabs=['overview','created','received','updates'];
export function workspaceTabFromHash(hash){
 const h=String(hash||'').replace(/^#/,'');
 if(h==='workspace')return 'overview';
 const tab=h.startsWith('workspace/')?h.slice(10):'';
 return workspaceTabs.includes(tab)?tab:null;
}
export function workspaceHash(tab){return tab==='overview'?'workspace':workspaceTabs.includes(tab)?'workspace/'+tab:'workspace'}
export const commercialSections=['overview','campaigns','profile','create','published'];
export function businessSectionFromHash(hash){const h=String(hash||'').replace(/^#/,'');if(h==='business')return 'overview';const s=h.startsWith('business/')?h.slice(9):'';return commercialSections.includes(s)?s:null;}
export function businessHash(section='overview'){return commercialSections.includes(section)&&section!=='overview'?'business/'+section:'business'}
export function activeDestination(view,tab,operationSection,businessSection){
 if(view==='business')return businessSection==='profile'?'plans':['campaigns','create','published'].includes(businessSection)?'campaigns':'home';
 if(view==='workspace')return ['updates','received'].includes(tab)?'updates':'activities';
 if(view==='templates')return 'templates';
 if(['services','studio','create'].includes(view))return 'services';
 if(view==='operations')return operationSection==='assistant'?'operations/assistant':'operations';
 if(view==='plans'||view==='plan-preview')return 'plans';
 if(['home','compose'].includes(view))return 'home';
 return null;
}
export function primaryDestinations(access,unverified){
 const business=!unverified&&businessEnabled(access);
 return [
 ['home','Home','home'],['services','Solutions','grid'],['templates','Templates','file'],['activities','Activities','activity'],['updates','Inbox','bell'],...(business?[['campaigns','Campaigns','chart']]:[['business','Business','request']])
 ];
}
