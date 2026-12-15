export function activitySections(record){
 const out=[['overview','Overview']];
 if(record?.survey||record?.tracking||record?.delivery)out.push(['responses',record.survey?'Responses':record.tracking?'Progress':'Documents']);
 if(record?.outcome?.role==='owner')out.push(['content','Live content']);
 if(record?.supportingFile)out.push(['supporting-file','Supporting document']);
 if(record?.shares)out.push(['share','Share & reach']);
 if(record?.conversation)out.push(['messages','Messages']);
 if(record?.reminders)out.push(['automation','Automation']);
 if(!record?.survey)out.push(['history','History']);
 return out;
}
export function contextualMapping(mappings,id){return Array.isArray(mappings)?mappings.find(m=>m.id===id)||null:null}
