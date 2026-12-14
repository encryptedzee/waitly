import {verifyPolarEvent} from '../../../../lib/polar-plus.mjs';
import {readBoundedBody} from '../../../../lib/connect-security.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req){try{
 const raw=await readBoundedBody(req,512000);
 verifyPolarEvent(Buffer.from(raw),req.headers,process.env.POLAR_WEBHOOK_SECRET);
 // Delivery is side-effect free; entitlements are read from canonical Polar state on every protected action.
 // Repeated or out-of-order signed events cannot grant access or duplicate charges.
 return new Response(null,{status:202});
 }catch(e){return new Response(null,{status:[400,403,413,503].includes(e?.status)?e.status:400})}}
