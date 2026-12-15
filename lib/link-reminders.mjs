export const reminderHours=[1,24,48];

export async function linkRemindersReady(sql){
 const [schema]=await sql`SELECT to_regprocedure('public.waitly_update_link_reminders(uuid,text,timestamptz,boolean,integer)') IS NOT NULL AS ready`;
 return schema?.ready===true;
}
