import {solutionGroups,getSolution,templateCatalog,solutionReady} from './solution-discovery.mjs';
import {solutionEntitlement,solutionExperience} from './solution-experience.mjs';

// Discovery describes existing capabilities; it is not an authorization source.
export function editorialAccess(kind,access,filesAvailable){
 if(!solutionReady(kind,filesAvailable))return 'Unavailable';
 const state=solutionEntitlement(kind,access);
 return state==='business'?'Business plan':state==='research-draft'?'Plus to publish':null;
}
export function editorialTone(kind){return solutionExperience(kind).tone}
function matches(term,...values){const q=String(term||'').trim().toLowerCase();return !q||values.filter(Boolean).join(' ').toLowerCase().includes(q)}
export function discoverSolutions({query='',group='all',access}={}){
 const groups=solutionGroups.map(g=>({...g,items:g.ids.map(getSolution).filter(t=>t&&matches(query,t.title,t.description,g.label)&&solutionEntitlement(t.id,access)!=='business')})).filter(g=>(group==='all'||g.label===group)&&g.items.length);
 const affiliate=getSolution('affiliate'),locked=solutionEntitlement('affiliate',access)==='business';
 if(locked&&(group==='all'||group==='Business & opportunities')&&matches(query,affiliate.title,affiliate.description,'Business & opportunities','Explore Business','affiliate campaign'))groups.push({label:'Explore Business',items:[affiliate]});
 return groups;
}
export function discoverTemplates({kind=null,filter='all',query=''}={}){
 return templateCatalog(kind).filter(e=>(kind||filter==='all'||e.kind===filter)&&matches(query,e.name,e.title,e.description,getSolution(e.kind)?.title));
}
