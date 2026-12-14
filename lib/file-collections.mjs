export async function fileCollectionsReady(sql){const [row]=await sql`SELECT to_regprocedure('public.waitly_file_limits_v3()') IS NOT NULL AS ready`;return row?.ready===true}
export function submitterName(value){if(typeof value!=='string')return '';return value.normalize('NFC').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim()}
export function fileAllowance(received,reserved,max,owner){return owner?{received:Number(received),reserved:Number(reserved),max,paused:Number(reserved)>=max}:{paused:Number(reserved)>=max}}
