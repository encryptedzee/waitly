import {templates} from './templates.mjs';
import {examples,studioKinds} from './studio.mjs';
export const pilotSolutions=['offer','survey','affiliate'];
export const solutionGroups=[{label:'Pilot solutions',ids:pilotSolutions}];
export function getSolution(id){return pilotSolutions.includes(id)?templates.find(t=>t.id===id):null}
export function solutionHash(id){return getSolution(id)?'services/'+id:'services'}
export function solutionFromHash(hash){const m=String(hash||'').replace(/^#/,'').match(/^(?:services|solutions)\/([a-z_]+)$/);return m&&getSolution(m[1])?m[1]:null}
export function solutionReady(id,filesAvailable){const t=getSolution(id);return !!t&&(t.ready||id==='files'&&filesAvailable===true)}
export function templateCatalog(kind=null){
 const visual=examples.map(e=>({id:e.id,kind:e.kind,name:e.name,source:'visual',title:e.title,description:e.description}));
 const presets=templates.filter(t=>!studioKinds.includes(t.id)&&(t.name||t.instructions)).map(t=>({id:'preset-'+t.id,kind:t.id,name:t.name||t.title,source:'preset',title:t.name,description:t.instructions}));
 return [...visual,...presets].filter(e=>pilotSolutions.includes(e.kind)&&(kind===null||e.kind===kind));
}
