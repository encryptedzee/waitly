import {pilotSolutions} from './solution-discovery.mjs';
import {templates} from './templates.mjs';
import {studioKinds} from './studio.mjs';
import {businessEnabled} from './business-policy.mjs';
import {mayPublishResearch} from './plus-policy.mjs';
export const researchKinds=['survey','feedback','poll'];
// Shared experience is never a source of server-side authorization.
export function solutionEntitlement(id,access){
 if(id==='affiliate')return businessEnabled(access)?'included':'business';
 if(researchKinds.includes(id))return mayPublishResearch(access)?'included':'research-draft';
 return 'included';
}
export function creationTarget(id,{access,filesAvailable=false,named=false,example}={}){
 if(!pilotSolutions.includes(id))return null;
 const t=templates.find(x=>x.id===id);if(!t||!(t.ready||id==='files'&&filesAvailable))return null;
 if(id==='affiliate')return {type:businessEnabled(access)?'campaign':'upgrade',hash:businessEnabled(access)?'business/create':'business'};
 if(studioKinds.includes(id)&&!(named&&researchKinds.includes(id)))return {type:'studio',hash:'studio/'+id+(example?'/'+example:'')};
 return {type:'request',hash:'create'};
}
// Each solution uses the same visual system, but its instructions are about
// the task the creator actually chose.
const profiles={
 custom:{tone:'focus',title:'What do you need?',intro:'What does a successful outcome look like?',placeholder:'e.g. Review my proposal',instructions:'Explain what the recipient should do.',detail:'Choose who should respond.'},
 approval:{tone:'focus',title:'What needs approval?',intro:'Give the reviewer context',placeholder:'e.g. Approve the final design',instructions:'Describe the decision and what must be reviewed.',detail:'Choose your reviewers.'},
 attendance:{tone:'people',title:'What are people attending?',intro:'Share the event details',placeholder:'e.g. Friday team meeting',instructions:'Explain when and where to attend.',detail:'Choose the people who should confirm.'},
 task:{tone:'focus',title:'What should get done?',intro:'Describe the expected result',placeholder:'e.g. Submit the weekly report',instructions:'Add the instructions and any completion criteria.',detail:'Choose who is responsible.'},
 milestones:{tone:'focus',title:'Name your project',intro:'Describe the project outcome',placeholder:'e.g. Website launch',instructions:'Explain the expected result and any constraints.',detail:'Break the work into milestones.'},
 files:{tone:'documents',title:'What documents do you need?',intro:'Tell people what to submit',placeholder:'e.g. School assignment submission',instructions:'List the documents, required format and any reference information.',detail:'Choose how submissions are collected.'},
 survey:{tone:'research',title:'What are you researching?',intro:'Introduce your survey',placeholder:'e.g. Student learning experience',instructions:'Explain the purpose and how responses will be used.',detail:'Make your questionnaire recognizable.'},
 feedback:{tone:'research',title:'What experience are you evaluating?',intro:'Tell people why their feedback matters',placeholder:'e.g. Customer service feedback',instructions:'Explain what you want to improve.',detail:'Give your feedback page an identity.'},
 poll:{tone:'research',title:'What decision needs a vote?',intro:'Explain the decision',placeholder:'e.g. Choose our next meeting time',instructions:'Give voters the context they need.',detail:'Choose the appearance of your poll.'},
 offer:{tone:'commerce',title:'Name your product collection',intro:'Introduce your offers',placeholder:'e.g. Weekend product offers',instructions:'Explain the products and why people should explore them.',detail:'Add your products.'},
 affiliate:{tone:'commerce',title:'Give your campaign a name',intro:'Tell your recommendation story',placeholder:'e.g. My summer favorites',instructions:'Explain why you recommend these products.',detail:'Add products with original merchant links.'},
 service:{tone:'commerce',title:'What service do you offer?',intro:'Introduce your service',placeholder:'e.g. Professional photography',instructions:'Explain who you help and what you provide.',detail:'Add your service, rates and availability.'},
 job:{tone:'people',title:'What role are you hiring for?',intro:'Introduce the opportunity',placeholder:'e.g. Frontend developer',instructions:'Explain the role and who you are looking for.',detail:'Add employer, location and role requirements.'},
 find_work:{tone:'people',title:'What kind of work are you seeking?',intro:'Introduce yourself',placeholder:'e.g. Available for freelance design',instructions:'Explain your skills and the opportunities you want.',detail:'Add skills, experience and availability.'},
 community:{tone:'people',title:'What are you bringing people together for?',intro:'Explain your community request',placeholder:'e.g. Volunteer for the clean-up',instructions:'Tell people why this matters and how they can help.',detail:'Describe your audience and desired action.'},
 event:{tone:'people',title:'What is your event called?',intro:'Invite people to your event',placeholder:'e.g. School open day',instructions:'Explain what attendees can expect.',detail:'Add the date, venue and event details.'}
};
export function solutionExperience(kind){return profiles[kind]||profiles.custom}
export const requestJourneySteps=kind=>['Title','Instructions',kind==='milestones'?'Milestones':researchKinds.includes(kind)?'Questions':kind==='files'?'Submissions':'Recipients','Deadline','Review','Share'];
