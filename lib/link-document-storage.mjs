import {deletePrivateFile} from './private-file-storage.mjs';
import {filesEnabled} from './file-policy.mjs';
import {linkDocumentReady} from './link-documents.mjs';

export const linkDocumentPath=id=>'waitly-link-documents/'+id;

export async function dropRetiredLinkDocument(sql,id){
 if(!id)return false;
 try{
  const [retired]=await sql`SELECT id FROM waitly_link_documents WHERE id=${id}::uuid AND state='retired'`;
  if(!retired)return false;
  await deletePrivateFile(sql,linkDocumentPath(id));
  await sql`DELETE FROM waitly_link_documents WHERE id=${id}::uuid AND state='retired'`;
  return true;
 }catch(error){
  console.warn('Supporting document cleanup deferred:',error?.code||'unknown');
  return false;
 }
}

export async function cleanLinkDocuments(sql,env=process.env){
 if(!filesEnabled(env)||!await linkDocumentReady(sql))return 0;
 const pending=await sql`
  WITH expired AS (
   SELECT id FROM waitly_link_documents WHERE state='reserved' AND created_at<now()-interval '1 day'
   ORDER BY created_at LIMIT 8 FOR UPDATE SKIP LOCKED
  ), retired AS (
   UPDATE waitly_link_documents d SET state='retired' FROM expired e WHERE d.id=e.id RETURNING d.id
  )
  SELECT id FROM retired UNION ALL
  SELECT id FROM (SELECT id FROM waitly_link_documents WHERE state='retired' ORDER BY created_at LIMIT 8) existing`;
 const removed=await Promise.all(pending.map(row=>dropRetiredLinkDocument(sql,row.id)));
 return removed.filter(Boolean).length;
}
