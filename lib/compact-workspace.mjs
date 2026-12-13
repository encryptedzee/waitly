export function managedActivityTabs(record,managed){
 if(!managed||record?.outcome?.role!=='owner')return [];
 return [['overview','Overview'],...(record.survey||record.delivery||record.tracking?[['responses',record.tracking?'Progress & files':record.delivery?'Documents':'Responses']]:[]),...(record.shares?[['share','Share & reach']]:[]),['history','History']];
}
export function canShowMeasuredDistribution(record,managed){return managed===true&&record?.outcome?.role==='owner'&&record.survey?.audience==='open'&&record.shares?.reusable===true}
export function activityProgress(record){
 const r=record||{},out=[];
 if(r.survey)out.push(['Accepted responses',r.survey.received??null,r.survey.target??null]);
 if(r.counts)out.push(['Completed participants',r.counts.completed??null,r.counts.total??null]);
 if(r.tracking&&Array.isArray(r.tracking.items)){out.push(['Accepted milestones',r.tracking.items.filter(m=>m.state==='accepted').length,r.tracking.items.length])}
 if(r.delivery)out.push(['Submitted documents',Array.isArray(r.delivery.files)?r.delivery.files.length:null,null]);
 return out;
}
