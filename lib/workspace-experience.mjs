export const businessSections=Object.freeze(['overview','alerts','products','connections','autopilot','team']);
export function previewDestination(hash){
 const h=String(hash||'').replace(/^#/,'');
 if(h==='preview/pro')return {plan:'pro',section:null};
 if(h==='preview/business')return {plan:'business',section:'overview'};
 if(h.startsWith('preview/business/')){
  const section=h.slice('preview/business/'.length);
  if(businessSections.includes(section))return {plan:'business',section};
 }
 return null;
}
export function previewSectionHref(section){return '#preview/business'+(section==='overview'?'':businessSections.includes(section)?'/'+section:'')}
