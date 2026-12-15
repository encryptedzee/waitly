import {randomUUID} from 'node:crypto';
import {neon} from '@neondatabase/serverless';
import {getPrivateFile,putPrivateFile} from '../../../lib/private-file-storage.mjs';
import {requireCreator} from '../../../lib/creator-auth.mjs';
import {extendedFilesReady,fileOptions,filesEnabled,validateFile} from '../../../lib/file-policy.mjs';
import {linkDocumentReady} from '../../../lib/link-documents.mjs';
import {dropRetiredLinkDocument,linkDocumentPath} from '../../../lib/link-document-storage.mjs';
import {limitActor,limitRequest} from '../../../lib/rate-limits.mjs';
import {digest,validToken} from '../../../lib/outcomes.mjs';
import {isOutcomeId} from '../../../lib/share-vault.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=30;
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const reply=(data,status=200)=>Response.json(data,{status,headers});
const notFound={error:'Supporting document unavailable.'};
const conflict={error:'The link changed or cannot accept a supporting document. Refresh the link and try again.'};
const validVersion=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
export async function POST(req){
 try{
  if(!filesEnabled()||!process.env.DATABASE_URL)return reply(notFound,503);
  const sql=neon(process.env.DATABASE_URL);
  await limitRequest(sql,req,'files');
  if(!await linkDocumentReady(sql))return reply(notFound,503);
  const type=req.headers.get('content-type')||'';
  if(type.startsWith('multipart/form-data')){
   const {uid}=await requireCreator(req);
   await limitActor(sql,'upload',uid);
   const extended=await extendedFilesReady(sql),{maxBytes}=fileOptions(extended);
   if(Number(req.headers.get('content-length')||0)>maxBytes+32768)return reply({error:'File too large.'},413);
   const form=await req.formData(),id=form.get('outcomeId'),file=form.get('file'),version=form.get('version');
   if(!isOutcomeId(id)||!validVersion(version)||!(file instanceof File))return reply({error:'Choose a file and refresh the link before uploading.'},400);
   if(file.size<1||file.size>maxBytes)return reply({error:'File too large or empty.'},400);
   const bytes=Buffer.from(await file.arrayBuffer());
   let info;
   try{info=validateFile(file.name,file.type,bytes,{extended})}catch(error){return reply({error:error.message},400)}
   const doc=randomUUID();
   const [reserved]=await sql`SELECT waitly_reserve_link_document(${doc}::uuid,${id}::uuid,${uid},${version}::timestamptz,${info.filename},${info.size}) AS ok`;
   if(!reserved?.ok)return reply(conflict,409);
   // An ambiguous storage failure leaves its reservation for reconciliation.
   await putPrivateFile(sql,linkDocumentPath(doc),bytes);
   const [published]=await sql`SELECT * FROM waitly_publish_link_document(${id}::uuid,${uid},${version}::timestamptz,${doc}::uuid)`;
   if(!published?.ok){
    await sql`UPDATE waitly_link_documents SET state='retired' WHERE id=${doc}::uuid AND state='reserved'`;
    await dropRetiredLinkDocument(sql,doc);
    return reply(conflict,409);
   }
   await dropRetiredLinkDocument(sql,published.retired);
   return reply({ok:true},201);
  }

  if(!type.startsWith('application/json'))return reply(notFound,415);
  const raw=await req.text();
  if(raw.length>2048)return reply(notFound,400);
  let body;try{body=JSON.parse(raw)}catch{return reply(notFound,400)}
  if(!body||!isOutcomeId(body.outcomeId)||!['download','remove'].includes(body.action))return reply(notFound,404);
  let owner=null,hash=null;
  if(body.managed===true)owner=(await requireCreator(req)).uid;
  else if(body.action==='download'&&validToken(body.token))hash=digest(body.token);
  else return reply(notFound,404);

  if(body.action==='remove'){
   if(!validVersion(body.version))return reply(conflict,400);
   await limitActor(sql,'upload',owner);
   const [removed]=await sql`SELECT * FROM waitly_publish_link_document(${body.outcomeId}::uuid,${owner},${body.version}::timestamptz,NULL::uuid)`;
   if(!removed?.ok)return reply(conflict,409);
   await dropRetiredLinkDocument(sql,removed.retired);
   return reply({ok:true});
  }
  const [file]=await sql`SELECT id,filename FROM waitly_link_documents WHERE outcome_id=${body.outcomeId}::uuid AND state='active'
   AND waitly_can_use_link_document(${body.outcomeId}::uuid,${owner},${hash})`;
  if(!file)return reply(notFound,404);
  await limitActor(sql,'download',owner||hash);
  const data=await getPrivateFile(sql,linkDocumentPath(file.id));
  if(!data)return reply(notFound,404);
  const safe=file.filename.replace(/[^a-zA-Z0-9._-]/g,'_');
  return new Response(data,{headers:{...headers,'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="'+safe+'"','Content-Security-Policy':"default-src 'none'; sandbox"}});
 }catch(error){
  if(error?.status===429)return Response.json({error:error.message},{status:429,headers:{...headers,'Retry-After':String(error.retryAfter)}});
  if([401,403,503].includes(error?.status))return reply({error:error.message},error.status);
  console.error('Supporting document operation failed:',error?.code||'unknown');
  return reply(notFound,503);
 }
}
