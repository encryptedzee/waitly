import {templates} from './templates.mjs';
import {plusPricing} from './plus-policy.mjs';
import {businessPricing} from './business-policy.mjs';
// Actual product routes, not a separate marketing feature registry.
const entries=[
 ['offer','Product Catalog','Shops and creators','Share a product catalog and collect buyer interest.'],
 ['survey','Live Survey','Teams and researchers','Collect answers and follow results as responses arrive.'],
 ['affiliate','Campaigns','Businesses and promoters','Share recommendations with direct merchant links.']
];
export const publicSolutions=entries.map(([kind,title,audience,description])=>{if(!templates.some(t=>t.id===kind))throw Error('Unknown public solution');return {kind,title,audience,description,href:'#services/'+kind,requirement:kind==='affiliate'?'Business':kind==='survey'?'Plus to publish':kind==='files'?'Storage required':null}});
export const publicPlans=[
 {id:'free',name:'Free',price:0,description:'Start with Product Catalog.',features:['One live Product Catalog','Merchant and affiliate links','Prepare survey drafts'],href:'#compose',action:'Get started free'},
 {id:'plus',name:'Plus',price:plusPricing.monthlyMinor/100,description:'Collect and understand responses.',features:['Everything in Free','Publish multiple Product Catalogs','Publish Live Surveys','Response analytics and report exports'],href:'#compose',action:'Explore Plus'},
 {id:'business',name:'Business',price:businessPricing.monthlyMinor/100,description:'Publish and measure campaigns.',features:['Everything in Plus','Publish Campaigns','Direct merchant links and engagement'],href:'#business',action:'Explore Business'}
];
