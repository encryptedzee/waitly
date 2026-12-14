import {affiliateUrl} from './affiliate.mjs';
const field=(v,max,required=false)=>{if(typeof v!=='string'||v.length>max)throw Error('Check the business details.');const clean=v.trim();if(required&&!clean)throw Error('Complete the required business details.');return clean};
export function validateBusinessProfile(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Enter your business profile.');
 if(!['affiliate','business','independent'].includes(raw.type))throw Error('Choose your business type.');
 return {name:field(raw.name,120,true),type:raw.type,description:field(raw.description,2000,true),website:affiliateUrl(raw.website??'')};
}
export const businessProfileReady=async sql=>(await sql`SELECT to_regclass('public.waitly_business_profiles') IS NOT NULL AS ready`)[0]?.ready===true;
