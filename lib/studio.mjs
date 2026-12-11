import {initialQuestions,validateSurvey} from './surveys.mjs';
export const studioKinds=['offer','service','job','find_work','community','survey','feedback','poll'];
export const themes=[{id:'mono',name:'Minimal',swatch:'#383838'},{id:'paper',name:'Editorial',swatch:'#a67c50'},{id:'ocean',name:'Ocean',swatch:'#315f84'},{id:'garden',name:'Botanical',swatch:'#496e55'},{id:'violet',name:'Creative',swatch:'#766093'}];
export const configs={
 offer:{label:'Product offer',noun:'product offer',art:'product',title:'Your product offer',fields:[['seller','Shop or seller'],['availability','Availability / location'],['delivery','Delivery or collection']]},
 service:{label:'Service offer',noun:'service offer',art:'service',title:'Your services',fields:[['seller','Business or professional'],['scope','Services included'],['rate','Starting price / rate'],['availability','Availability']]},
 job:{label:'Job opportunity',noun:'job opportunity',art:'job',title:'Your job opportunity',fields:[['seller','Hiring organization'],['role','Role / department'],['location','Location / remote'],['terms','Requirements / engagement']]},
 find_work:{label:'Find work or clients',noun:'professional profile',art:'service',title:'Available for work',fields:[['seller','Your professional name'],['skills','Skills / specialism'],['experience','Experience'],['availability','Availability / location']]},
 community:{label:'Reach people',noun:'community request',art:'community',title:'Your community request',fields:[['seller','Organizer'],['audience','Who can help'],['action','What people can do']]},
 survey:{label:'Survey',noun:'survey',art:'survey',title:'Your survey',fields:[['seller','Organization or researcher'],['purpose','Purpose of research'],['duration','Estimated time']]},
 feedback:{label:'Customer feedback',noun:'feedback collection',art:'survey',title:'Customer feedback',fields:[['seller','Organization'],['purpose','What feedback will improve'],['duration','Estimated time']]},
 poll:{label:'Poll or vote',noun:'poll',art:'survey',title:'Your poll',fields:[['seller','Organizer'],['purpose','Decision being made'],['duration','Estimated time']]}
};
export const MAX_COVER_LENGTH=110000;
const str=(v,n)=>{if(typeof v!=='string'||v.length>n)throw Error('A visual page field is invalid or too long.');return v.trim()};
export function validatePresentation(raw){
 if(raw==null)return null;
 if(typeof raw!=='object'||Array.isArray(raw)||!studioKinds.includes(raw.kind)||!themes.some(t=>t.id===raw.theme))throw Error('Choose a supported page style.');
 const c=configs[raw.kind],fields={};for(const [key] of c.fields)fields[key]=str(raw.fields?.[key]??'',180);
 if(raw.art!==true&&raw.art!==false)throw Error('Invalid illustration choice.');
 let items=[];if(raw.kind==='offer'){if(!Array.isArray(raw.items)||raw.items.length<1||raw.items.length>4)throw Error('Add 1 to 4 products.');items=raw.items.map(i=>{const name=str(i?.name,100),price=str(i?.price,60),detail=str(i?.detail,240);if(!name)throw Error('Enter a name for each product.');return {name,price,detail}})}
 const cover=raw.cover??null;if(cover!==null&&(typeof cover!=='string'||cover.length>MAX_COVER_LENGTH||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(cover)))throw Error('Use a small JPEG cover image.');
 return {kind:raw.kind,theme:raw.theme,art:raw.art,fields,items,cover};
}
export function studioRoute(hash){const m=String(hash||'').replace(/^#/,'').match(/^studio\/([a-z_]+)(?:\/([a-z0-9_-]+))?$/);if(!m||!studioKinds.includes(m[1]))return null;const example=m[2]?examples.find(e=>e.id===m[2]&&e.kind===m[1]):null;if(m[2]&&!example)return null;return {kind:m[1],example:example?.id||null}}
export const examples=[
 {id:'studio-shop',kind:'offer',name:'Studio essentials',theme:'paper',title:'Everyday workspace essentials',description:'A small collection of practical accessories for a comfortable workspace. Contact us to confirm availability before arranging an order.',fields:{seller:'Example Studio',availability:'Available locally',delivery:'Collection or delivery by arrangement'},items:[{name:'Desk lamp',price:'$35',detail:'Warm adjustable lighting'},{name:'Desk organizer',price:'$18',detail:'Compact storage for your essentials'}]},
 {id:'creative-service',kind:'service',name:'Creative studio',theme:'violet',title:'Web design for small businesses',description:'Tell us what you are building. We will discuss your goals, timeline and a tailored proposal.',fields:{seller:'Example Creative',scope:'Website design and landing pages',rate:'Quote after consultation',availability:'Remote appointments'}},
 {id:'career-opening',kind:'job',name:'Team hiring',theme:'ocean',title:'Join our customer success team',description:'We are looking for a collaborative communicator who enjoys helping customers. Express interest to receive further application details.',fields:{seller:'Example Company',role:'Customer success associate',location:'Remote / hybrid',terms:'Relevant communication experience'}},
 {id:'freelance-profile',kind:'find_work',name:'Freelancer profile',theme:'mono',title:'Available for new design projects',description:'I help teams communicate clearly through design. If you know a team that needs this service, please pass this page on.',fields:{seller:'Example Designer',skills:'Brand identity and digital design',experience:'Portfolio available on request',availability:'New projects this month'}},
 {id:'research-study',kind:'survey',name:'Research questionnaire',theme:'ocean',title:'Digital services research',description:'Help us understand your experience using digital services. Please avoid identifying or sensitive information in your responses.',fields:{seller:'Example Research Group',purpose:'Understand service preferences',duration:'2 minutes'},questions:[{prompt:'How often do you use digital services?',type:'choice',options:['Daily','Weekly','Occasionally']},{prompt:'What could improve your experience?',type:'text',options:[]}]},
 {id:'customer-voice',kind:'feedback',name:'Customer experience',theme:'garden',title:'Help us improve our service',description:'We would appreciate your feedback about your recent experience.',fields:{seller:'Example Business',purpose:'Improve service quality',duration:'1 minute'}},
 {id:'team-choice',kind:'poll',name:'Team decision',theme:'mono',title:'Choose our next team event',description:'Choose the option you prefer so we can plan together.',fields:{seller:'Example Team',purpose:'Plan our next event',duration:'Less than a minute'},questions:[{prompt:'Which event would you prefer?',type:'choice',options:['Workshop','Outdoor activity','Team lunch']}]},
 {id:'community-help',kind:'community',name:'Community invitation',theme:'garden',title:'Help our neighborhood clean-up',description:'Join a volunteer initiative or pass this invitation to someone who can help.',fields:{seller:'Example Community',audience:'Local volunteers',action:'Express interest and we will share arrangements'}}
];
export function makeStudioDraft(kind,exampleId,seed){
 const c=configs[kind];if(!c)throw Error('Unknown service');const ex=examples.find(e=>e.kind===kind&&e.id===exampleId);
 const fields=Object.fromEntries(c.fields.map(([key])=>[key,ex?.fields?.[key]||'']));
 return {title:seed?.title??ex?.title??'',description:seed?.description??ex?.description??'',questions:seed?.questions?.length?seed.questions.map(q=>({...q,options:[...q.options]})):ex?.questions?ex.questions.map(q=>({...q,options:[...q.options]})):initialQuestions(kind),target:seed?.target||20,deadline:seed?.deadline||'',relay:seed?.relay===true,theme:ex?.theme||'mono',art:!!ex,fields,items:kind==='offer'?(ex?.items||[{name:'',price:'',detail:''}]).map(i=>({...i})):[],cover:null};
}
export function studioPayload(kind,d,now=Date.now()){
 const title=str(d.title,120),description=str(d.description,2000),deadline=Date.parse(d.deadline);
 if(!title||!description||!Number.isFinite(deadline)||deadline<=now)throw Error('Add a title, page description and future closing date.');
 const presentation=validatePresentation({kind,theme:d.theme,art:d.art,fields:d.fields,items:d.items,cover:d.cover});
 const survey=validateSurvey({questions:d.questions,target:d.target,relay:d.relay,outreach:d.relay},[]);
 return {action:'create',mode:'request',title,description,deadline:new Date(deadline).toISOString(),participants:[],survey,presentation};
}
