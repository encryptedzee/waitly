export async function linkDocumentReady(sql){
 const [schema]=await sql`SELECT to_regprocedure('public.waitly_publish_link_document(uuid,text,timestamptz,uuid)') IS NOT NULL AS ready`;
 return schema?.ready===true;
}
