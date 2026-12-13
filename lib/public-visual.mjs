import {neon} from '@neondatabase/serverless';
import {headers} from 'next/headers';
import {cache} from 'react';
import {limitRequest} from './rate-limits.mjs';
import {openShares,isOutcomeId} from './share-vault.mjs';
import {digest,validToken} from './outcomes.mjs';
import {validatePresentation} from './studio.mjs';

// No lookup by owner or participant token. Only explicitly public reusable visual pages.
export const readPublicVisual=cache(async function(id){
 if(!isOutcomeId(id)||!process.env.DATABASE_URL||!process.env.WAITLY_LINK_KEY)return null;
 const sql=neon(process.env.DATABASE_URL);
 await limitRequest(sql,{headers:await headers()},'outcomes');
 const [row]=await sql`SELECT o.id,o.title,o.description,o.deadline,o.status,o.owner_uid,o.guest_hash,o.share_ciphertext,p.presentation,s.questions,s.target,s.closed_at,s.relay,s.outreach_enabled FROM waitly_outcomes o JOIN waitly_presentations p ON p.outcome_id=o.id JOIN waitly_surveys s ON s.outcome_id=o.id WHERE o.id=${id}::uuid AND o.completion_rule='single' AND o.owner_uid IS NOT NULL AND o.status<>'cancelled' AND p.presentation->'publicPreview'='true'::jsonb`;
 if(!row)return null;
 let p,shares;try{p=validatePresentation(row.presentation);shares=openShares(row.share_ciphertext,process.env.WAITLY_LINK_KEY,row.owner_uid,row.id)}catch{return null}
 if(p?.publicPreview!==true||shares?.publicPreview!==true||shares?.reusable!==true||shares?.id!==row.id||!validToken(shares.guest)||digest(shares.guest)!==row.guest_hash)return null;
 const open=['pending','in_progress'].includes(row.status)&&!row.closed_at&&Date.parse(row.deadline)>Date.now();
 return {token:shares.guest,title:row.title,description:row.description,presentation:p,record:{outcome:{id:row.id,title:row.title,deadline:row.deadline,status:row.status,role:'guest'},survey:{questions:row.questions,target:row.target,open,audience:'open',relay:row.relay===true,outreach:row.relay===true&&row.outreach_enabled===true}}};
});
export function publicOrigin(){
 for(const candidate of [process.env.WAITLY_PUBLIC_ORIGIN,process.env.VERCEL_PROJECT_PRODUCTION_URL&&'https://'+process.env.VERCEL_PROJECT_PRODUCTION_URL,'https://waitly-pi-six.vercel.app']){
  if(!candidate)continue;try{const url=new URL(candidate);if(url.protocol==='https:'&&!url.username&&!url.password&&url.pathname==='/'&&!url.search&&!url.hash)return url.origin}catch{}
 }
 return 'https://waitly-pi-six.vercel.app';
}
export const publicPhoto=p=>p.cover||p.items?.find(x=>x.photo)?.photo||null;
