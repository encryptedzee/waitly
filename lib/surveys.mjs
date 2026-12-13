export const surveyTemplates=new Set(['survey','feedback','poll','offer','service','job','find_work','community','event']);
export const blankQuestion=()=>({prompt:'',type:'choice',options:['','']});
export function initialQuestions(template){
 if(template==='feedback')return [{prompt:'How satisfied are you with your experience?',type:'choice',options:['Very satisfied','Satisfied','Neutral','Dissatisfied','Very dissatisfied']},{prompt:'What could we improve?',type:'text',options:[]}];
 if(template==='event')return [{prompt:'Your name',type:'text',options:[]},{prompt:'Your email or other preferred contact method',type:'text',options:[]},{prompt:'Will you attend?',type:'choice',options:['Yes, register me','I would like more details']}];
 if(template==='poll')return [{prompt:'Which option do you prefer?',type:'choice',options:['Option A','Option B']}];
 if(['offer','service','job','find_work','community'].includes(template))return [
 {prompt:template==='job'?'Would you like to discuss this opportunity?':template==='find_work'?'Do you have a relevant job or project?':template==='community'?'Can you help with this request?':'Would you like to discuss this offer?',type:'choice',options:['Yes, please contact me','I need more details']},
 {prompt:'Your message and preferred contact method (write Skip if you prefer not to share).',type:'text',options:[]}];
 return [blankQuestion()];
}
export const validResponseKey=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
export function validateSurvey(config,participants=[]){
 if(config===undefined)return null;
 if(!config||typeof config!=='object'||Array.isArray(config)||!Array.isArray(config.questions)||config.questions.length<1||config.questions.length>10)throw Error('Add 1 to 10 questions.');
 const target=participants.length||Number(config.target);
 if(!Number.isInteger(target)||target<1||target>200)throw Error('Choose a response target from 1 to 200.');
 const questions=config.questions.map(q=>{
  const prompt=typeof q?.prompt==='string'?q.prompt.trim():'';
  if(!prompt||prompt.length>160||!['choice','text'].includes(q?.type))throw Error('Each question needs a valid prompt of up to 160 characters.');
  let options=[];
  if(q.type==='choice'){
   if(!Array.isArray(q.options)||q.options.length<2||q.options.length>6)throw Error('Choice questions need 2 to 6 options.');
   options=q.options.map(x=>typeof x==='string'?x.trim():'');
   if(options.some(x=>!x||x.length>80)||new Set(options.map(x=>x.toLowerCase())).size!==options.length)throw Error('Use distinct options of up to 80 characters.');
  }
  return {prompt,type:q.type,options};
 });
 return {questions,target,relay:!participants.length&&config.relay===true,outreach:!participants.length&&config.relay===true&&config.outreach===true};
}
export function validateAnswers(questions,answers){
 if(!Array.isArray(answers)||answers.length!==questions.length)throw Error('Answer every question.');
 return questions.map((q,i)=>{
  const v=typeof answers[i]==='string'?answers[i].trim():'';
  if(!v||v.length>500||(q.type==='choice'&&!q.options.includes(v)))throw Error('Answer every question using the available choices.');
  return v;
 });
}
export function analyzeSurvey(questions,rows){
 return questions.map((q,i)=>q.type==='choice'?{...q,answered:rows.filter(r=>q.options.includes(r.answers?.[i])).length,counts:q.options.map(option=>({option,count:rows.filter(r=>r.answers?.[i]===option).length}))}:{...q,answered:rows.filter(r=>typeof r.answers?.[i]==='string'&&r.answers[i]).length,comments:rows.filter(r=>typeof r.answers?.[i]==='string'&&r.answers[i]).map(r=>({text:r.answers[i],name:r.member_name||null}))});
}

// Shared server-side availability check; the database remains authoritative at submission.
export function collectionOpen(status,closedAt,deadline,now=Date.now()){
 const end=deadline instanceof Date?deadline.getTime():Date.parse(deadline);
 return ['pending','in_progress'].includes(status)&&!closedAt&&Number.isFinite(now)&&Number.isFinite(end)&&end>now;
}
