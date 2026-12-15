export const linkMessageLimit=2000;

export async function linkMessagingReady(sql){
 const [schema]=await sql`SELECT to_regprocedure('public.waitly_send_link_message(uuid,text,text,uuid,uuid,text)') IS NOT NULL AS ready`;
 return schema?.ready===true;
}
