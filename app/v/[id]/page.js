import {validRelayCode} from '../../../lib/relay.mjs';
import {notFound} from 'next/navigation';
import {readPublicVisual,publicOrigin} from '../../../lib/public-visual.mjs';
import {shareCardData,CARD_WIDTH,CARD_HEIGHT} from '../../../lib/share-card.mjs';
import PublicExperience from './public-experience.js';
export const dynamic='force-dynamic';
export async function generateMetadata({params}){
 const {id}=await params;const x=await readPublicVisual(id);
 if(!x)return {title:'Fultrail',robots:{index:false,follow:false}};
 const url=publicOrigin()+'/v/'+id,{title,description}=shareCardData(x);
 return {title:x.title+' | Fultrail',description,robots:{index:false,follow:false},referrer:'no-referrer',openGraph:{title,description,url,siteName:'Fultrail',type:'website',images:[{url:url+'/image',width:CARD_WIDTH,height:CARD_HEIGHT,alt:title+' — Fultrail'}]},twitter:{card:'summary_large_image',title,description,images:[url+'/image']}};
}
export default async function Page({params,searchParams}){const {id}=await params;const x=await readPublicVisual(id);if(!x)notFound();const {r}=await searchParams;return <PublicExperience experience={x} source={validRelayCode(r)?r.toLowerCase():null}/>}
