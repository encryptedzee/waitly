export const workspaceTabs=['overview','created','received','updates'];
export function workspaceTabFromHash(hash){
 const h=String(hash||'').replace(/^#/,'');
 if(h==='workspace')return 'overview';
 const tab=h.startsWith('workspace/')?h.slice(10):'';
 return workspaceTabs.includes(tab)?tab:null;
}
export function workspaceHash(tab){return tab==='overview'?'workspace':workspaceTabs.includes(tab)?'workspace/'+tab:'workspace'}
export function activeDestination(view,tab){if(view==='workspace')return tab==='received'?'received':tab==='updates'?'updates':'activities';if(view==='services'||view==='studio'||view==='create')return 'services';if(view==='templates')return 'templates';if(view==='plans'||view==='plan-preview')return 'plans';if(['home','compose'].includes(view))return 'compose';return null}
