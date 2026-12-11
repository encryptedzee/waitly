import {checkedDraft,draftPayload} from './composer.mjs';
// Deliberately bounded text revisions; unsupported requests never mutate a draft.
export function reviseRulesDraft(previous,instruction){
 const d=checkedDraft(previous),s=String(instruction||'').trim();
 if(!s||s.length>8000)throw Error('Enter a revision of up to 8000 characters.');
 const changes={};let m;
 if((m=s.match(/^(?:change|set|extend) (?:the )?(?:deadline|duration)(?: to)? (\d{1,3}) days?\.?$/i))){
  const n=Number(m[1]);if(n<1||n>365)throw Error('Choose 1–365 days.');changes.days=n;
 }else if((m=s.match(/^(?:change|set) (?:the )?(?:response )?target(?: to)? (\d{1,3})(?: responses)?\.?$/i))){
  const n=Number(m[1]);if(d.kind!=='survey'||d.audience!=='open'||n<1||n>200)throw Error('Choose 1–200 responses for an open collection.');changes.target=n;
 }else if((m=s.match(/^(?:change|set) (?:the )?title(?: to|:)?\s+(.+)$/i))){
  changes.title=m[1].trim();
 }else if((m=s.match(/^add (?:a )?(?:written )?question\s*:\s*(.+)$/i))){
  if(d.kind!=='survey'||d.questions.length>=10)throw Error('Choose a survey with fewer than ten questions.');
  if(d.questions.some(q=>q.prompt.toLowerCase()===m[1].trim().toLowerCase()))throw Error('That question already exists.');
  changes.questions=[...d.questions,{prompt:m[1].trim(),type:'text',options:[]}];
 }else if((m=s.match(/^add (?:a )?milestone\s*:\s*(.+)$/i))){
  if(d.kind!=='project'||d.milestones.length>=20)throw Error('Choose a project with fewer than twenty milestones.');
  if(d.milestones.some(x=>x.toLowerCase()===m[1].trim().toLowerCase()))throw Error('That milestone already exists.');
  changes.milestones=[...d.milestones,m[1].trim()];
 }else throw Error('Try set title to …, set target to 50, set duration to 30 days, add question: …, or add milestone: …. You can also edit directly.');
 return {draft:checkedDraft({...d,...changes,relay:d.relay}),durationChanged:Object.hasOwn(changes,'days')};
}
export function reviewAssistantDraft(draft,deadline,filesAvailable){
 const checked=checkedDraft(draft),payload=draftPayload(checked,deadline,filesAvailable);
 return {draft:checked,deadline:payload.deadline,payload};
}
export function assistantPublishBody(review,operationId){
 if(typeof operationId!=='string'||!(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(operationId)))throw Error('Invalid approval operation.');
 return {action:'assistant_publish',approved:true,operationId,draft:review.draft,deadline:review.deadline};
}
