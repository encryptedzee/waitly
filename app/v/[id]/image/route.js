import {ImageResponse} from 'next/og';
import {readPublicVisual} from '../../../../lib/public-visual.mjs';
import {shareCardData,CARD_WIDTH,CARD_HEIGHT} from '../../../../lib/share-card.mjs';
import ShareCardArt from '../../../share-card-art.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(req,{params}){const {id}=await params;const x=await readPublicVisual(id);if(!x)return new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}});return new ImageResponse(<ShareCardArt card={shareCardData(x)}/>,{width:CARD_WIDTH,height:CARD_HEIGHT,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}})}
