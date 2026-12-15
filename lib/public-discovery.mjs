import {templates} from './templates.mjs';
import {plusPricing} from './plus-policy.mjs';
import {businessPricing} from './business-policy.mjs';
// Actual product routes, not a separate marketing feature registry.
const entries=[
 ['approval','Work & approvals','Teams, freelancers and agencies','Request a decision and see where the work stands.'],
 ['survey','Surveys & research','Researchers, universities and HR','Collect answers with a reusable link and understand the responses.'],
 ['files','Documents & assignments','Students, schools and organizations','Receive files privately from your intended audience.'],
 ['offer','Products & services','Shops, freelancers and creators','Share a product or service page and collect interest.'],
 ['affiliate','Affiliate campaigns','Affiliate marketers and businesses','Share product recommendations with direct merchant links.'],
 ['community','People & participation','Communities, NGOs and event organizers','Invite people to respond, participate or help.']
];
export const publicSolutions=entries.map(([kind,title,audience,description])=>{if(!templates.some(t=>t.id===kind))throw Error('Unknown public solution');return {kind,title,audience,description,href:'#services/'+kind,requirement:kind==='affiliate'?'Business':kind==='survey'?'Plus to publish':kind==='files'?'Storage required':null}});
export const publicPlans=[
 {id:'free',name:'Free',price:0,description:'For everyday requests and personal productivity.',features:['Request links and progress tracking','Checklists and deadlines','Basic notifications','Survey drafts and testing'],href:'#compose',action:'Get started free'},
 {id:'plus',name:'Plus',price:plusPricing.monthlyMinor/100,description:'Collect, distribute and understand responses.',features:['Everything in Free','Publish surveys, feedback and polls','Response analytics and report exports','Measured Relay on eligible collections','Up to 8 images per page'],href:'#compose',action:'Explore Plus'},
 {id:'business',name:'Business',price:businessPricing.monthlyMinor/100,description:'Share recommendations and measure commercial interest.',features:['Everything in Plus','Branded affiliate campaigns','Direct merchant destination links','Community Relay and recorded engagement'],href:'#business',action:'Explore Business'}
];
