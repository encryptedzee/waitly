import {readAccountAccess} from '../../../lib/account-access.mjs';
import {collectionLimits} from '../../../lib/collection-limits.mjs';
import {fileCollectionsReady,submitterName} from '../../../lib/file-collections.mjs';
import {neon} from '@neondatabase/serverless';
import {limitRequest,limitActor,clientSubject} from '../../../lib/rate-limits.mjs';
import {randomUUID} from 'node:crypto';
import {put,get} from '@vercel/blob';
import {requireCreator} from '../../../lib/creator-auth.mjs';
import {isOutcomeId} from '../../../lib/share-vault.mjs';
import {validToken,digest} from '../../../lib/outcomes.mjs';
import {validateFile,filesEnabled,fileOptions,extendedFilesReady} from '../../../lib/file-policy.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=30;
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const reply=(data,status=200)=>Response.json(data,{status,headers});
export async function POST(req){try{
 if(!filesEnabled()||!process.env.DATABASE_URL)return reply({error:'Private file storage is not enabled.'},503);
 const sql=neon(process.env.DATABASE_URL),type=req.headers.get('content-type')||'';await limitRequest(sql,req,'files');
 if(type.startsWith('multipart/form-data')){
  const extended=await extendedFilesReady(sql),{maxBytes}=fileOptions(extended);
  if(Number(req.headers.get('content-length')||0)>maxBytes+32768)return reply({error:'File too large.'},413);
  const form=await req.formData(),file=form.get('file'),token=form.get('token'),outcome=form.get('outcomeId'),positionValue=form.get('position');
  if(!validToken(token)||!isOutcomeId(outcome))return reply({error:'Request not found'},404);
  if(!(file instanceof File)||file.size<1||file.size>maxBytes)return reply({error:'Choose one file up to '+(maxBytes/1048576)+' MB.'},400);
  const pos=positionValue===null||positionValue===''?null:Number(positionValue);
  if(pos!==null&&(!Number.isInteger(pos)||pos<1||pos>20))return reply({error:'Invalid milestone'},400);
  const bytes=Buffer.from(await file.arrayBuffer());let info;try{info=validateFile(file.name,file.type,bytes,{extended})}catch(e){return reply({error:e.message},400)}
  const id=randomUUID(),hash=digest(token),modern=await fileCollectionsReady(sql);
  let open=false;
  if(modern){
   const [target]=await sql`SELECT o.owner_uid,EXISTS(SELECT 1 FROM waitly_open_file_collections WHERE outcome_id=o.id) AS open FROM waitly_outcomes o WHERE o.id=${outcome}::uuid AND o.owner_uid IS NOT NULL AND ((o.completion_rule='single' AND o.guest_hash=${hash}) OR EXISTS(SELECT 1 FROM waitly_participants p WHERE p.outcome_id=o.id AND p.token_hash=${hash}))`;
   if(!target)return reply({error:'Request not found'},404);
   open=target.open===true;
   await limitActor(sql,'upload',open?hash+':'+clientSubject(req):hash);
   const name=open?submitterName(form.get('submitter')):'';
   if(open&&(!name||name.length>120))return reply({error:'Enter your name or submission reference (up to 120 characters).'},400);
   const limit=collectionLimits(await readAccountAccess(sql,target.owner_uid)).files;
   const [reserve]=await sql`SELECT waitly_reserve_file_v3(${id}::uuid,${outcome}::uuid,${hash}::text,${pos}::integer,${info.filename}::text,${info.mediaType}::text,${info.size}::integer,${target.owner_uid}::text,${limit}::integer,${name}::text,true) AS result`;
   if(!['reserved','open_reserved'].includes(reserve?.result))return reply({code:reserve?.result,error:reserve?.result==='collection_limit'?'This collection is temporarily full. Contact the organizer.':reserve?.result==='storage_limit'?'File storage allowance reached. Contact the organizer.':'Upload not permitted or collection closed.'},409);
   open=reserve.result==='open_reserved';
  }else{
   await limitActor(sql,'upload',hash);
   const [reserve]=await sql`SELECT waitly_reserve_file(${id}::uuid,${outcome}::uuid,${hash}::text,${pos}::integer,${info.filename}::text,${info.mediaType}::text,${info.size}::integer) AS ok`;
   if(!reserve?.ok)return reply({error:'Upload not permitted, request closed, or testing quota reached.'},409);
  }
  await put((open?'waitly-open-files/':'waitly-files/')+id,bytes,{access:'private',addRandomSuffix:false,allowOverwrite:false,contentType:'application/octet-stream'});
  const [ready]=open?await sql`SELECT waitly_ready_open_file(${id}::uuid,${hash}::text) AS ok`:await sql`SELECT waitly_ready_file(${id}::uuid,${hash}::text) AS ok`;
  if(!ready?.ok)return reply({error:'Request changed during upload. File is not available; contact the test administrator.'},409);
  return reply({ok:true,id},201);
 }
 if(!type.startsWith('application/json'))return reply({error:'Invalid request'},415);
 const raw=await req.text();if(raw.length>2048)return reply({error:'Invalid request'},400);
 let b;try{b=JSON.parse(raw)}catch{return reply({error:'Invalid request'},400)}
 if(!b||b.action!=='download'||!isOutcomeId(b.id)||!isOutcomeId(b.outcomeId))return reply({error:'File not found'},404);
 let uid=null,hash=null;if(b.managed===true){uid=(await requireCreator(req)).uid}else{if(!validToken(b.token))return reply({error:'File not found'},404);hash=digest(b.token)}
 let open=false;let rows=[];
 if(uid&&await fileCollectionsReady(sql)){rows=await sql`SELECT f.id,f.filename,f.byte_size FROM waitly_open_files f JOIN waitly_outcomes o ON o.id=f.outcome_id WHERE f.id=${b.id}::uuid AND o.id=${b.outcomeId}::uuid AND o.owner_uid=${uid} AND f.state='ready'`;open=rows.length>0}
 if(!rows.length)rows=await sql`SELECT f.id,f.filename,f.byte_size FROM waitly_files f JOIN waitly_outcomes o ON o.id=f.outcome_id WHERE f.id=${b.id}::uuid AND o.id=${b.outcomeId}::uuid AND f.state='ready' AND ((${uid}::text IS NOT NULL AND o.owner_uid=${uid}) OR (${hash}::text IS NOT NULL AND ((o.completion_rule='single' AND f.member_id IS NULL AND o.guest_hash=${hash}) OR EXISTS(SELECT 1 FROM waitly_participants p WHERE p.id=f.member_id AND p.outcome_id=o.id AND p.token_hash=${hash}))))`;
 if(!rows.length)return reply({error:'File not found'},404);
 await limitActor(sql,'download',uid||hash);
 const f=rows[0],result=await get((open?'waitly-open-files/':'waitly-files/')+f.id,{access:'private'});
 if(!result||result.statusCode!==200||!result.stream)return reply({error:'File unavailable'},404);
 const safe=f.filename.replace(/[^a-zA-Z0-9._-]/g,'_');
 return new Response(result.stream,{headers:{...headers,'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="'+safe+'"','Content-Security-Policy':"default-src 'none'; sandbox"}});
 }catch(e){if(e?.status===429)return Response.json({error:e.message},{status:429,headers:{'Cache-Control':'no-store','Retry-After':String(e.retryAfter)}});if([401,403,503].includes(e?.status))return reply({error:e.message},e.status);console.error('Waitly file operation failed:',e?.code||'unknown');return reply({error:'File operation failed. No successful upload is confirmed.'},503)}}
