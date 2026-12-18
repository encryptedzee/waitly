import {MEDIA_BUDGET} from './media-budget.mjs';
import {catalogKind,affiliateUrl,affiliateQuestions} from './affiliate.mjs';
import {validateVisualOptions} from './visual-links.mjs';
import {initialQuestions,validateSurvey} from './surveys.mjs';
import {previewText} from './share-card.mjs';
import {validateProductIllustration} from './product-illustrations.mjs';
export const studioKinds=['offer','affiliate','service','job','find_work','community','event','survey','feedback','poll'];
export const themes=[{id:'mono',name:'Minimal',swatch:'#383838'},{id:'paper',name:'Editorial',swatch:'#a67c50'},{id:'ocean',name:'Ocean',swatch:'#315f84'},{id:'garden',name:'Botanical',swatch:'#496e55'},{id:'violet',name:'Creative',swatch:'#766093'}];
export const configs={
 offer:{label:'Product offer',noun:'product offer',art:'product',title:'Your product offer',fields:[['seller','Shop or seller'],['availability','Availability / location'],['delivery','Delivery or collection']]},
 affiliate:{label:'Affiliate Marketing',noun:'affiliate campaign',art:'product',title:'Your affiliate recommendations',fields:[['seller','Creator or brand name'],['availability','Who these products are for'],['delivery','Merchant or affiliate program']]},
 service:{label:'Service offer',noun:'service offer',art:'service',title:'Your services',fields:[['seller','Business or professional'],['scope','Services included'],['rate','Starting price / rate'],['availability','Availability']]},
 job:{label:'Job opportunity',noun:'job opportunity',art:'job',title:'Your job opportunity',fields:[['seller','Hiring organization'],['role','Role / department'],['location','Location / remote'],['terms','Requirements / engagement']]},
 find_work:{label:'Find work or clients',noun:'professional profile',art:'service',title:'Available for work',fields:[['seller','Your professional name'],['skills','Skills / specialism'],['experience','Experience'],['availability','Availability / location']]},
 community:{label:'Reach people',noun:'community request',art:'community',title:'Your community request',fields:[['seller','Organizer'],['audience','Who can help'],['action','What people can do']]},
 event:{label:'Event registration',noun:'event invitation',art:'event',title:'Your event',fields:[['seller','Organizer'],['date','Event date & time (include timezone)'],['venue','Venue / online location'],['agenda','What attendees can expect']]},
 survey:{label:'Survey',noun:'survey',art:'survey',title:'Your survey',fields:[['seller','Organization or researcher'],['purpose','Purpose of research'],['duration','Estimated time']]},
 feedback:{label:'Customer feedback',noun:'feedback collection',art:'survey',title:'Customer feedback',fields:[['seller','Organization'],['purpose','What feedback will improve'],['duration','Estimated time']]},
 poll:{label:'Poll or vote',noun:'poll',art:'survey',title:'Your poll',fields:[['seller','Organizer'],['purpose','Decision being made'],['duration','Estimated time']]}
};
export const MAX_COVER_LENGTH=MEDIA_BUDGET.cover;
export const MAX_PRODUCTS=6,MAX_PRODUCT_PHOTO=MEDIA_BUDGET.product,NEW_COVER_LENGTH=MEDIA_BUDGET.share,MAX_MEDIA_LENGTH=MEDIA_BUDGET.total;
export const blankProduct=()=>({name:'',price:'',detail:'',photo:null});
export const PRODUCT_QUESTION='Which product are you interested in?';
const str=(v,n)=>{if(typeof v!=='string'||v.length>n)throw Error('A visual page field is invalid or too long.');return v.trim()};
function imageValue(value,limit){if(value==null)return null;if(typeof value!=='string'||value.length>limit||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value))throw Error('Use a small JPEG photo.');return value}
export function validateProduct(i){const name=str(i?.name,100),price=str(i?.price,60),detail=str(i?.detail,4000);if(!name)throw Error('Enter a product name.');const url=affiliateUrl(i.affiliateUrl),illustration=validateProductIllustration(i.illustration);return {name,price,detail,photo:imageValue(i.photo,MAX_PRODUCT_PHOTO),...(illustration?{illustration}:{}),...(url?{affiliateUrl:url}:{})}}
export function saveCatalogItem(items,index,draft){const item=validateProduct(draft);if(!Array.isArray(items)||items.length>MAX_PRODUCTS)throw Error('Invalid product list.');if(index===null){if(items.length>=MAX_PRODUCTS)throw Error('This pilot supports up to '+MAX_PRODUCTS+' products per page.');return [...items,item]}if(!Number.isInteger(index)||index<0||index>=items.length)throw Error('Product not found.');return items.map((v,i)=>i===index?item:v)}
export function productQuestions(items,questions,affiliate=false){const custom=questions.filter(q=>q.prompt!==PRODUCT_QUESTION);if(items.length<2&&!affiliate)return custom;if(custom.length>9)throw Error('Use up to nine additional questions; one is reserved for product choice.');return [{prompt:PRODUCT_QUESTION,type:'choice',options:[...items.map((x,i)=>(i+1)+'. '+(x.name.trim()||'Product '+(i+1))),...(affiliate?['None of these']:[])]},...custom]}
export function pageQuestions(kind,d){return catalogKind(kind)?productQuestions(d.items,d.questions,kind==='affiliate'):d.questions}
// Question photos belong to the visual presentation, while survey definitions and
// response values retain their original immutable shape.
export const questionPhotos=questions=>(questions||[]).flatMap((question,index)=>question.photo?[{index,photo:question.photo}]:[]);
export function validateQuestionPhotos(raw){
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>10)throw Error('Invalid question attachments.');
 const seen=new Set();
 return raw.map(item=>{
  if(!Number.isInteger(item?.index)||item.index<0||item.index>=10||seen.has(item.index)||item.photo==null)throw Error('Invalid question attachment.');
  seen.add(item.index);
  return {index:item.index,photo:imageValue(item.photo,MAX_PRODUCT_PHOTO)};
 });
}
export function validateQuestionPhotoAlignment(presentation,questions){
 if((presentation?.questionPhotos||[]).some(item=>item.index>=questions.length))throw Error('A question attachment does not belong to a question.');
}
export function mediaLength(items,cover,previewImage,photos=[]){return (cover?.length||0)+(previewImage?.length||0)+items.reduce((n,x)=>n+(x.photo?.length||0),0)+photos.reduce((n,x)=>n+(x.photo?.length||0),0)}
export function validatePresentation(raw){
 if(raw==null)return null;
 if(typeof raw!=='object'||Array.isArray(raw)||!studioKinds.includes(raw.kind)||!themes.some(t=>t.id===raw.theme))throw Error('Choose a supported page style.');
 const c=configs[raw.kind],fields={};for(const [key] of c.fields)fields[key]=str(raw.fields?.[key]??'',4000);
 if(raw.art!==true&&raw.art!==false)throw Error('Invalid illustration choice.');
 let items=[];if(catalogKind(raw.kind)){if(!Array.isArray(raw.items)||raw.items.length<1||raw.items.length>MAX_PRODUCTS)throw Error('Add 1 to '+MAX_PRODUCTS+' products.');items=raw.items.map(validateProduct);if(raw.kind==='affiliate'&&items.some(x=>!x.affiliateUrl))throw Error('Add an affiliate destination to every product.')}
 const cover=imageValue(raw.cover,MAX_COVER_LENGTH),previewImage=imageValue(raw.previewImage,NEW_COVER_LENGTH);
 const previewTitle=previewText(raw.previewTitle,100),previewDescription=previewText(raw.previewDescription,180);
 if(raw.previewArtOnly!==undefined&&typeof raw.previewArtOnly!=='boolean')throw Error('Invalid preview artwork choice.');
 const photos=validateQuestionPhotos(raw.questionPhotos);
 if(mediaLength(items,cover,previewImage,photos)>MAX_MEDIA_LENGTH)throw Error('The photo collection exceeds the pilot limit. Remove a cover, product photo or question image.');
 const customFields=raw.customFields??[];
 if(!Array.isArray(customFields)||customFields.length>100)throw Error('Invalid custom details.');
 const details=customFields.map(x=>({label:str(x?.label,200),value:str(x?.value,4000)})).filter(x=>x.label&&x.value);
 const result={...(details.length?{customFields:details}:{}),kind:raw.kind,theme:raw.theme,art:raw.art,fields,items,cover,...(photos.length?{questionPhotos:photos}:{}),...validateVisualOptions(raw)};
 if(result.publicPreview===true){if(previewTitle)result.previewTitle=previewTitle;if(previewDescription)result.previewDescription=previewDescription;if(raw.previewArtOnly===true)result.previewArtOnly=true;else if(previewImage)result.previewImage=previewImage;}
 if(new TextEncoder().encode(JSON.stringify(result)).length>MEDIA_BUDGET.presentation)throw Error('Page exceeds the storage limit. Shorten the content or remove a photo.');
 return result;
}
export function studioRoute(hash){const m=String(hash||'').replace(/^#/,'').match(/^studio\/([a-z_]+)(?:\/([a-z0-9_-]+))?$/);if(!m||!studioKinds.includes(m[1]))return null;const example=m[2]?examples.find(e=>e.id===m[2]&&e.kind===m[1]):null;if(m[2]&&!example)return null;return {kind:m[1],example:example?.id||null}}
export const examples=[
 {id:'studio-shop',kind:'offer',name:'Audio product showcase',theme:'violet',title:'Discover your next headphones',description:'Explore the product, ask about availability and register your interest. This is an editable example.',fields:{seller:'Example Audio Shop',availability:'Confirm availability',delivery:'Delivery or collection by arrangement'},items:[{name:'Over-ear headphones',price:'',detail:'Replace with your product specifications'}]},
 {id:'creative-service',kind:'service',name:'Creative studio',theme:'violet',title:'Web design for small businesses',description:'Tell us what you are building. We will discuss your goals, timeline and a tailored proposal.',fields:{seller:'Example Creative',scope:'Website design and landing pages',rate:'Quote after consultation',availability:'Remote appointments'}},
 {id:'career-opening',kind:'job',name:'Team hiring',theme:'ocean',title:'Join our customer success team',description:'We are looking for a collaborative communicator who enjoys helping customers. Express interest to receive further application details.',fields:{seller:'Example Company',role:'Customer success associate',location:'Remote / hybrid',terms:'Relevant communication experience'}},
 {id:'freelance-profile',kind:'find_work',name:'Freelancer profile',theme:'mono',title:'Available for new design projects',description:'I help teams communicate clearly through design. If you know a team that needs this service, please pass this page on.',fields:{seller:'Example Designer',skills:'Brand identity and digital design',experience:'Portfolio available on request',availability:'New projects this month'}},
 {id:'innovation-workshop',kind:'event',name:'Event registration',theme:'violet',title:'Product innovation workshop',description:'Join a hands-on workshop to explore new ideas, meet other participants and build practical skills. Register your interest below.',fields:{seller:'Example organizer',date:'Choose your event date and time',venue:'Add your venue or online location',agenda:'Interactive sessions and networking'}},
 {id:'research-study',kind:'survey',name:'Research questionnaire',theme:'ocean',title:'Digital services research',description:'Help us understand your experience using digital services. Please avoid identifying or sensitive information in your responses.',fields:{seller:'Example Research Group',purpose:'Understand service preferences',duration:'2 minutes'},questions:[{prompt:'How often do you use digital services?',type:'choice',options:['Daily','Weekly','Occasionally']},{prompt:'What could improve your experience?',type:'text',options:[]}]},
 {id:'customer-voice',kind:'feedback',name:'Customer experience',theme:'garden',title:'Help us improve our service',description:'We would appreciate your feedback about your recent experience.',fields:{seller:'Example Business',purpose:'Improve service quality',duration:'1 minute'}},
 {id:'team-choice',kind:'poll',name:'Team decision',theme:'mono',title:'Choose our next team event',description:'Choose the option you prefer so we can plan together.',fields:{seller:'Example Team',purpose:'Plan our next event',duration:'Less than a minute'},questions:[{prompt:'Which event would you prefer?',type:'choice',options:['Workshop','Outdoor activity','Team lunch']}]},
 {id:'community-help',kind:'community',name:'Community invitation',theme:'garden',title:'Help our neighborhood clean-up',description:'Join a volunteer initiative or pass this invitation to someone who can help.',fields:{seller:'Example Community',audience:'Local volunteers',action:'Express interest and we will share arrangements'}}
];
export function makeStudioDraft(kind,exampleId,seed){
 const c=configs[kind];if(!c)throw Error('Unknown service');const ex=examples.find(e=>e.kind===kind&&e.id===exampleId);
 const fields=Object.fromEntries(c.fields.map(([key])=>[key,ex?.fields?.[key]||'']));
 return {title:seed?.title??ex?.title??'',description:seed?.description??ex?.description??'',questions:seed?.questions?.length?seed.questions.map(q=>({...q,options:[...q.options]})):ex?.questions?ex.questions.map(q=>({...q,options:[...q.options]})):kind==='affiliate'?affiliateQuestions():initialQuestions(kind),target:seed?.target||20,deadline:seed?.deadline||'',relay:seed?.relay===true,theme:ex?.theme||'mono',art:!!ex,publicPreview:false,previewTitle:'',previewDescription:'',previewImage:null,previewArtOnly:false,actionLabel:'',actionUrl:'',customFields:[],fields,items:catalogKind(kind)?(ex?.items||[]).map(i=>({...blankProduct(),...i})):[],cover:null};
}
export function studioPayload(kind,d,now=Date.now()){
 const title=str(d.title,120),description=str(d.description,2000),deadline=Date.parse(d.deadline);
 if(!title||!description||!Number.isFinite(deadline)||deadline<=now)throw Error('Add a title, page description and future closing date.');
 const photos=questionPhotos(pageQuestions(kind,d));
 const presentation=validatePresentation({kind,questionPhotos:photos,theme:d.theme,art:d.art,fields:d.fields,customFields:d.customFields,items:d.items,cover:d.cover,publicPreview:d.publicPreview,previewTitle:d.previewTitle,previewDescription:d.previewDescription,previewImage:d.previewImage,previewArtOnly:d.previewArtOnly,actionLabel:d.actionLabel,actionUrl:d.actionUrl});
 const survey=validateSurvey({questions:pageQuestions(kind,{...d,items:presentation.items}),target:d.target,relay:d.relay,outreach:d.relay},[]);
 validateQuestionPhotoAlignment(presentation,survey.questions);
 return {action:'create',mode:'request',title,description,deadline:new Date(deadline).toISOString(),participants:[],survey,presentation};
}
