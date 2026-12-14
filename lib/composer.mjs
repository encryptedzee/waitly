import {validateSurvey,initialQuestions,MAX_OPTION_LENGTH} from './surveys.mjs';
import {validateMilestones} from './milestones.mjs';
export const kinds=['survey','project','documents','approval','request'];
export const kindLabels={survey:'Survey or outreach',project:'Tracked project',documents:'Document collection',approval:'Approval request',request:'Custom request'};
export function checkedDraft(raw){
 if(!raw||typeof raw!=='object'||!kinds.includes(raw.kind))throw Error('Choose a supported activity type.');
 const str=(v,n)=>{if(typeof v!=='string'||v.length>n)throw Error('A draft field is invalid or too long.');return v.trim()};
 const list=(v,n,len)=>{if(!Array.isArray(v)||v.length>n)throw Error('The draft exceeds our current limits.');return v.map(x=>str(x,len))};
 const num=(v,max)=>{if(!Number.isInteger(v)||v<0||v>max)throw Error('The draft has an unsupported target or duration.');return v};
 const kind=raw.kind,audience=raw.audience;if(!['single','named','open'].includes(audience)||kind==='project'&&audience!=='single'||kind!=='survey'&&audience==='open'||kind==='survey'&&audience==='single')throw Error('Choose a supported audience.');
 if(!Array.isArray(raw.questions)||raw.questions.length>10)throw Error('Surveys support up to 10 questions.');
 const questions=raw.questions.map(q=>{if(!q||!['choice','text'].includes(q.type))throw Error('Unsupported question type.');return {prompt:str(q.prompt,160),type:q.type,options:q.type==='choice'?list(q.options,6,MAX_OPTION_LENGTH):[]}});
 return {kind,title:str(raw.title,120),description:str(raw.description,2000),audience,participants:list(raw.participants,20,80),target:num(raw.target,200),days:num(raw.days,365),relay:raw.relay===true,questions,milestones:list(raw.milestones,20,120),warnings:list(raw.warnings,8,250)};
}
// Deliberately narrow rules for explicit outreach commands. Draft review is mandatory.
export function outreachTemplate(first){
 const text=String(first||'').trim().replace(/^(?:please\s+|help me\s+|i (?:want|need|would like) to\s+|create\s+(?:a |an )?)/i,'');
 if(/^(?:sell\b|selling\b|product offer\b|share\s+(?:a |my |our )?product offer\b)/i.test(text))return 'offer';
 if(/^(?:offer\s+(?:a |my |our )?services?\b|service offer\b|promote\s+(?:my |our )?services?\b)/i.test(text))return 'service';
 if(/^(?:share\s+(?:a |an |our |my )?job\b|job opportunity\b|find\s+(?:job )?candidates\b|recruit\b)/i.test(text))return 'job';
 if(/^(?:find\s+(?:work|clients|a job|freelance projects)\b|look(?:ing)? for\s+(?:work|clients|a job)\b|share\s+my\s+portfolio\b)/i.test(text))return 'find_work';
 if(/^(?:reach\s+people\b|community request\b|find\s+(?:people|volunteers)\s+who\b)/i.test(text))return 'community';
 return null;
}
export function parsePrompt(input){
 const prompt=String(input||'').trim();if(!prompt||prompt.length>8000)throw Error('Write an instruction of 1–8000 characters.');
 const rows=prompt.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const items=rows.map(s=>s.match(/^(?:question\s*|q\s*)?\d+\s*[.):\-]\s*(.+)$/i)?.[1]||s.match(/^\s*[-*]\s+(.+)$/)?.[1]).filter(Boolean);
 const first=rows.find(s=>!(/^(?:question\s*|q\s*)?\d+\s*[.):\-]/i.test(s)))||'';
 const outreach=outreachTemplate(first);
 const survey=!!outreach||/\b(survey|questionnaire|poll|feedback|responses)\b/i.test(first)||items.some(s=>s.includes('?'));
 const kind=survey?'survey':/\b(project|milestones?|checklist|track)\b/i.test(first)?'project':/\b(collect|submit|upload|receive)\b.*\b(documents?|files?|photos?|assignments?|pdfs?)\b/i.test(first)?'documents':/\b(approval|approve|sign.off)\b/i.test(first)?'approval':'request';
 const warnings=['Prepared with text rules, not a language model. Check the interpretation before creating.'];
 const duration=prompt.match(/\b(?:within|in|for)\s+(\d{1,3})\s*(days?|weeks?)\b/i);const days=duration?Number(duration[1])*(duration[2].toLowerCase().startsWith('week')?7:1):0;
 const targetMatch=prompt.match(/\b(\d{1,4})\s+(?:responses|respondents|customers|students|people|participants|buyers|leads|clients|applicants|inquiries)\b/i);
 const target=targetMatch?Number(targetMatch[1]):0;
 const named=prompt.match(/(?:participants|recipients|members|names)\s*:\s*([^\n]+)/i);
 const participants=named?named[1].split(/[,;]/).map(s=>s.trim()).filter(Boolean):[];
 if(items.length>(kind==='survey'?10:20))throw Error('Too many numbered items for one activity. Split the collection or shorten the list.');
 const titleMatch=prompt.match(/^title\s*:\s*(.+)$/im);
 const title=titleMatch?titleMatch[1].trim():outreach?first.slice(0,120):kind==='survey'&&/\bcustomer\s+(?:satisfaction|feedback)/i.test(prompt)?'Customer feedback':kind==='survey'?'New survey':kind==='project'?'New tracked project':kind==='documents'?'Document collection':kind==='approval'?'Approval request':first.slice(0,120);
 let questions=[];
 if(kind==='survey'){
  questions=(outreach?items.filter(s=>s.includes('?')):items).map(s=>{const at=s.indexOf('?');const end=at>=0?s.slice(at+1).trim():'';const opts=end.replace(/^options?\s*:\s*/i,'').replace(/[.]$/,'').split(/\s*(?:,|\/|\||\bor\b)\s*/i).filter(Boolean);return {prompt:at>=0?s.slice(0,at+1):s,type:opts.length>=2&&opts.length<=6?'choice':'text',options:opts.length>=2&&opts.length<=6?opts:[]}});
  if(outreach&&!questions.length){questions=initialQuestions(outreach);warnings.push('Suggested outreach questions. Review the offer, target, deadline and optional Relay sharing. No orders, payments or job applications are automatically processed.')}
  if(!questions.length&&/\bcustomer\s+(?:satisfaction|feedback)/i.test(prompt)){questions=initialQuestions('feedback');warnings.push('Suggested questions from the feedback template; review or replace them.')}
  if(!questions.length)warnings.push('Add questions or paste a numbered list. Free text rules cannot invent a reliable questionnaire from a topic.');
 }
 const milestones=kind==='project'?items:[];
 if(kind==='project'&&!milestones.length)warnings.push('Add the checklist items, or paste them as numbered lines.');
 if(kind==='documents')warnings.push('This workflow requires at least one document per recipient; separate required file categories are not supported yet.');
 if(!days||days>365)warnings.push('Choose a future deadline.');
 if(kind==='survey'&&!participants.length&&(!target||target>200))warnings.push('Confirm a response target (1–200).');
 if(kind==='project'&&participants.length)warnings.push('Tracked projects support one recipient only. Review the audience.');
 if(/\b(?:group|members|recipients|participants)\b/i.test(first)&&!participants.length&&kind!=='survey'&&kind!=='project')warnings.push('If this is a group request, switch to named recipients and add their names.');
 return checkedDraft({kind,title,description:prompt.length<=2000?prompt:prompt.slice(0,2000),audience:kind==='project'?'single':participants.length?'named':kind==='survey'?'open':'single',participants:kind==='project'?[]:participants,target:target<=200?target:0,days:days<=365?days:0,relay:false,questions,milestones,warnings:warnings.slice(0,8)});
}
export function draftPayload(d,deadline,filesAvailable){
 const v=checkedDraft(d);const title=v.title,description=v.description,time=Date.parse(deadline);if(!title||!Number.isFinite(time)||time<=Date.now())throw Error('Choose a title and a future deadline.');
 const participants=v.audience==='named'?v.participants.map(s=>s.trim()):[];
 if(v.audience==='named'&&(participants.length<2||participants.some(s=>!s)||new Set(participants.map(s=>s.toLowerCase())).size!==participants.length))throw Error('Enter at least two distinct participant names.');
 if(v.kind==='documents'&&!filesAvailable)throw Error('Private document storage is not available.');
 return {action:'create',mode:'request',title,description,deadline:new Date(time).toISOString(),participants,...(v.kind==='survey'?{survey:validateSurvey({questions:v.questions,target:v.target,relay:v.relay,outreach:v.relay},participants)}:{}),...(v.kind==='project'?{milestones:validateMilestones(v.milestones,participants)}:{}),...(v.kind==='documents'?{fileRequest:true}:{})};
}
export const draftSchema={type:'object',additionalProperties:false,properties:{kind:{type:'string',enum:kinds},title:{type:'string'},description:{type:'string'},audience:{type:'string',enum:['single','named','open']},participants:{type:'array',items:{type:'string'}},target:{type:'integer'},days:{type:'integer'},relay:{type:'boolean'},questions:{type:'array',items:{type:'object',additionalProperties:false,properties:{prompt:{type:'string'},type:{type:'string',enum:['choice','text']},options:{type:'array',items:{type:'string'}}},required:['prompt','type','options']}},milestones:{type:'array',items:{type:'string'}},warnings:{type:'array',items:{type:'string'}}},required:['kind','title','description','audience','participants','target','days','relay','questions','milestones','warnings']};
