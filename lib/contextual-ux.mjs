export function activitySections(record){
 const out=[['overview','Overview']];
 if(record?.survey||record?.tracking||record?.delivery)out.push(['responses',record.survey?'Responses':record.tracking?'Progress':'Documents']);
 if(record?.shares)out.push(['share','Share & reach']);
 if(!record?.survey)out.push(['history','History']);
 return out;
}
export function contextualMapping(mappings,id){return Array.isArray(mappings)?mappings.find(m=>m.id===id)||null:null}
