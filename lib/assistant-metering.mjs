import {randomUUID} from 'node:crypto';
export const draftModel='google/gemini-3.5-flash-lite';
export const draftOutputLimit=3500;
// Conservative pilot reservation, not a guarantee of maximum provider cost.
// Reassess against current endpoint pricing and verified usage before release.
export const draftReservationMicros=100000;
export const validGenerationId=id=>typeof id==='string'&&/^gen_[A-Za-z0-9]{20,80}$/.test(id);
export function gatewayCostMicros(payload,id){
 const d=payload?.data;
 if(!validGenerationId(id)||d?.id!==id||d.model!==draftModel||d.is_byok!==false||typeof d.total_cost!=='number'||!Number.isFinite(d.total_cost)||d.total_cost<0||d.total_cost>1000000)return null;
 return Math.ceil(d.total_cost*1000000);
}
export async function settleKnownGeneration(store,attempt,lookup){
 if(attempt?.state!=='awaiting_cost'||!validGenerationId(attempt.generation_id))return 'pending';
 let micros;try{micros=gatewayCostMicros(await lookup(attempt.generation_id),attempt.generation_id)}catch{return 'pending'}
 if(micros===null)return 'pending';
 const settled=await store.settle(attempt.operation_id,attempt.generation_id,micros);
 return ['settled','already_settled','overrun'].includes(settled)?settled:'pending';
}
export async function meteredDraft({store,request,send,lookup,newId=randomUUID}){
 const raw=JSON.stringify(request);
 if(request.model!==draftModel||request.max_tokens!==draftOutputLimit||request.stream!==false||Object.hasOwn(request,'tools')||Buffer.byteLength(raw)>48000)throw Object.assign(Error('Model request exceeds the approved draft scope.'),{status:400});
 const prior=await store.pending();
 if(prior){
  const state=await settleKnownGeneration(store,prior,lookup);
  if(!['settled','already_settled'].includes(state))throw Object.assign(Error('Previous model cost is awaiting reconciliation. Use the text organizer.'),{status:409});
 }
 const op=newId(),reserved=await store.reserve(op,draftReservationMicros);
 if(reserved!=='reserved')throw Object.assign(Error(reserved==='limit'?'AI spending allowance reached. Use the text organizer.':reserved==='pending'?'Previous model cost is awaiting reconciliation.':'AI spending is not available for this account.'),{status:reserved==='limit'||reserved==='pending'?409:403});
 // No automatic provider retry. Unknown or interrupted outcomes retain the
 // reservation and block new requests until trusted reconciliation.
 const response=await send(raw);
 if(!response.ok)return {response,result:null,costStatus:'pending'};
 const result=await response.json();
 if(!validGenerationId(result?.id))return {response,result,costStatus:'pending'};
 const attached=await store.attach(op,result.id);
 if(attached!=='attached'&&attached!=='already_attached')throw Object.assign(Error('Model receipt requires reconciliation. Use the text organizer.'),{status:503});
 const costStatus=await settleKnownGeneration(store,{state:'awaiting_cost',operation_id:op,generation_id:result.id},lookup);
 return {response,result,costStatus};
}
export function assistantSpendStore(sql,uid){return {
 async pending(){const [r]=await sql`SELECT operation_id,generation_id,state FROM waitly_ai_attempts WHERE owner_uid=${uid} AND state<>'settled' ORDER BY created_at LIMIT 1`;return r||null},
 async reserve(op,estimate){const [r]=await sql`SELECT waitly_begin_ai_attempt(${uid},${op}::uuid,${estimate}::bigint) AS result`;return r?.result},
 async attach(op,id){const [r]=await sql`SELECT waitly_attach_ai_generation(${uid},${op}::uuid,${id}) AS result`;return r?.result},
 async settle(op,id,micros){const [r]=await sql`SELECT waitly_finish_ai_attempt(${uid},${op}::uuid,${id},${micros}::bigint) AS result`;return r?.result}
}}
