import {evaluateProduct} from './business-monitoring.mjs';
// Synthetic example, no connector or business account data.
export const exampleThroughDate='2026-12-10';
const days=(n,fn)=>Array.from({length:n},(_,i)=>({date:new Date(Date.parse(exampleThroughDate+'T00:00:00Z')-i*86400000).toISOString().slice(0,10),complete:true,...fn(i)}));
export const exampleProducts=[
 {connectionId:'shopify',productId:'a',productName:'Wireless headphones',throughDate:exampleThroughDate,days:days(14,i=>({views:70,purchases:i<7?(i<2?1:0):2}))},
 {connectionId:'woocommerce',productId:'b',productName:'Office chair',throughDate:exampleThroughDate,days:days(50,()=>({views:0,purchases:0}))},
 {connectionId:'shopify',productId:'c',productName:'Desk lamp',throughDate:exampleThroughDate,days:days(14,i=>({views:100,purchases:i<7?6:4}))},
 {connectionId:'analytics',productId:'d',productName:'New collection',throughDate:exampleThroughDate,days:days(3,()=>({views:0,purchases:0}))}
];
export const exampleReports=()=>exampleProducts.map(evaluateProduct);
