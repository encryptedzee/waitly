import {templates} from './templates.mjs';
import {surveyTemplates,validateSurvey,validateAnswers} from './surveys.mjs';
import {validateMilestones} from './milestones.mjs';
export function compactRequestPayload(d,now=Date.now()){
 const t=templates.find(x=>x.id===d?.template);
 if(!t||(!t.ready&&t.id!=='files')||t.id==='files'&&!d.filesAvailable)throw Error('Choose an available activity type.');
 const title=typeof d.title==='string'?d.title.trim():'',description=typeof d.description==='string'?d.description.trim():'',due=Date.parse(d.deadline);
 if(!title||title.length>120)throw Error('Enter an activity title of up to 120 characters.');
 if(!Number.isFinite(due)||due<=now)throw Error('Choose a deadline in the future.');
 if(description.length>2000)throw Error('Keep instructions within 2,000 characters.');
 if(t.id==='milestones'&&d.group)throw Error('Tracked projects require one responsible person.');
 const participants=d.group===true&&Array.isArray(d.names)?d.names.map(n=>typeof n==='string'?n.trim():''):[];
 if(d.group&&(participants.length<2||participants.length>20||participants.some(n=>!n||n.length>80)||new Set(participants.map(n=>n.toLowerCase())).size!==participants.length))throw Error('Enter 2 to 20 unique participant names.');
 return {action:'create',mode:'request',title,description,deadline:new Date(due).toISOString(),participants,
 ...(t.id==='files'?{fileRequest:true,...(d.openFiles===true&&!d.group?{openFiles:true}:{})}:{}),
 ...(surveyTemplates.has(t.id)?{survey:validateSurvey({questions:d.questions,target:d.responseTarget,relay:d.relay===true,outreach:d.relay===true},participants)}:{}),
 ...(t.id==='milestones'?{milestones:validateMilestones(d.milestones,participants)}:{})};
}
export function responsePage(questions,index=0,conversational=false){
 if(!Array.isArray(questions)||questions.length<1||questions.length>10)throw Error('Invalid collection questions.');
 const short=!conversational&&questions.length<=3,current=Math.max(0,Math.min(Number.isInteger(index)?index:0,questions.length-1));
 return {short,current,indices:short?questions.map((_,i)=>i):[current],last:short||current===questions.length-1};
}
export function checkedResponse(questions,answers){return validateAnswers(questions,answers)}
