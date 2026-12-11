import 'server-only';
// Reads only the authenticated creator. A not-yet-migrated pilot stays usable.
export async function readCommercialUsage(sql,uid){
 if(typeof uid!=='string'||!uid.startsWith('neon:')||uid.length>125)throw Object.assign(Error('Sign in to continue'),{status:401});
 const [schema]=await sql`SELECT to_regprocedure('public.waitly_research_usage(text)') IS NOT NULL AS ready`;
 if(!schema?.ready)return null;
 const [row]=await sql`SELECT public.waitly_research_usage(${uid}::text) AS usage`;
 return row?.usage||null;
}
