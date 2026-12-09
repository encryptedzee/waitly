export const dynamic='force-dynamic';
export function GET(){return Response.json({service:'waitly',status:'ok',databaseConfigured:Boolean(process.env.DATABASE_URL)},{headers:{'Cache-Control':'no-store'}})}
