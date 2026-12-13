import {ImageResponse} from 'next/og';
import ShareCardArt from '../share-card-art.js';
import {genericShareCard,CARD_WIDTH,CARD_HEIGHT} from '../../lib/share-card.mjs';
export const runtime='nodejs';
export async function GET(){return new ImageResponse(<ShareCardArt card={genericShareCard()}/>,{width:CARD_WIDTH,height:CARD_HEIGHT,headers:{'Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff'}})}
