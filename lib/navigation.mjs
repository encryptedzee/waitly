export const workspaceTabs=['overview','created','received','updates'];
export function workspaceTabFromHash(hash){
 const h=String(hash||'').replace(/^#/,'');
 if(h==='workspace')return 'overview';
 const tab=h.startsWith('workspace/')?h.slice(10):'';
 return workspaceTabs.includes(tab)?tab:null;
}
export function workspaceHash(tab){return tab==='overview'?'workspace':workspaceTabs.includes(tab)?'workspace/'+tab:'workspace'}
export function activeDestination(view,tab,operationSection){
 if(view==='workspace')return tab==='updates'?'updates':'activities';
 if(view==='templates')return 'templates';
 if(['services','studio','create'].includes(view))return 'services';
 if(view==='operations')return operationSection==='assistant'?'operations/assistant':'operations';
 if(view==='plans'||view==='plan-preview')return 'plans';
 if(['home','compose'].includes(view))return 'home';
 return null;
}
export function primaryDestinations(access,unverified){
 const plan=unverified?'free':access?.plan;
 return [
 ['home','Home','home'],['activities','Activities','activity'],['templates','Templates','file'],['updates','Inbox','bell']
 ];
}
