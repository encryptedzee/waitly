import {verifyPolarEvent} from '../../../../lib/polar-plus.mjs';
import {readBoundedBody} from '../../../../lib/connect-security.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req){try{
 const secret=process.env.POLAR_SANDBOX_WEBHOOK_SECRET;
 if(process.env.POLAR_SANDBOX_ENABLED!=='true'||!secret||secret===process.env.POLAR_WEBHOOK_SECRET)return new Response(null,{status:503});
 const raw=await readBoundedBody(req,512000);
 verifyPolarEvent(Buffer.from(raw),req.headers,secret);
 // Test webhooks never write into the live ledger; access is read from sandbox state for the tester.
 return new Response(null,{status:202});
 }catch(e){return new Response(null,{status:[400,403,413,503].includes(e?.status)?e.status:400})}}
