import {neon} from '@neondatabase/serverless';
import {headers} from 'next/headers';
import {cache} from 'react';
import {limitRequest} from './rate-limits.mjs';
import {openShares,isOutcomeId} from './share-vault.mjs';
import {digest,validToken} from './outcomes.mjs';
import {validatePresentation,validateQuestionPhotoAlignment} from './studio.mjs';
import {resolveVisualOrigin,isExplicitPublicVisual} from './visual-links.mjs';

// No lookup by owner or participant token. Only explicitly public reusable visual pages.
export const readPublicVisual=cache(async function(id){
 if(!isOutcomeId(id)||!process.env.DATABASE_URL||!process.env.WAITLY_LINK_KEY)return null;
 const sql=neon(process.env.DATABASE_URL);
 await limitRequest(sql,{headers:await headers()},'outcomes');
 const [row]=await sql`SELECT o.id,o.title,o.description,o.deadline,o.status,o.updated_at,to_char(o.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS content_version,o.owner_uid,o.guest_hash,o.share_ciphertext,p.presentation,s.questions,s.target,s.closed_at,s.relay,s.outreach_enabled FROM waitly_outcomes o JOIN waitly_presentations p ON p.outcome_id=o.id JOIN waitly_surveys s ON s.outcome_id=o.id WHERE o.id=${id}::uuid AND o.completion_rule='single' AND o.owner_uid IS NOT NULL AND o.status<>'cancelled' AND p.presentation->'publicPreview'='true'::jsonb`;
 if(!row)return null;
 let p,shares;try{p=validatePresentation(row.presentation);validateQuestionPhotoAlignment(p,row.questions);shares=openShares(row.share_ciphertext,process.env.WAITLY_LINK_KEY,row.owner_uid,row.id)}catch{return null}
 if(!isExplicitPublicVisual(row.id,p,shares)||!validToken(shares.guest)||digest(shares.guest)!==row.guest_hash)return null;
 const open=['pending','in_progress'].includes(row.status)&&!row.closed_at&&Date.parse(row.deadline)>Date.now();
 return {token:shares.guest,title:row.title,description:row.description,presentation:p,record:{outcome:{id:row.id,title:row.title,deadline:row.deadline,status:row.status,updated_at:row.updated_at,content_version:row.content_version,role:'guest',description:row.description},survey:{questions:row.questions,target:row.target,open,audience:'open',relay:row.relay===true,outreach:row.relay===true&&row.outreach_enabled===true}}};
});
export const publicOrigin=()=>resolveVisualOrigin(process.env);
export const publicPhoto=p=>p.cover||p.items?.find(x=>x.photo)?.photo||null;
