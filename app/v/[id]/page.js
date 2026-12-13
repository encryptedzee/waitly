import {notFound} from 'next/navigation';
import {readPublicVisual,publicOrigin} from '../../../lib/public-visual.mjs';
import {previewDescription} from '../../../lib/visual-links.mjs';
import PublicExperience from './public-experience.js';
export const dynamic='force-dynamic';
export async function generateMetadata({params}){
 const {id}=await params;const x=await readPublicVisual(id);
 if(!x)return {title:'Waitly',robots:{index:false,follow:false}};
 const url=publicOrigin()+'/v/'+id,description=previewDescription(x.description);
 return {title:x.title+' | Waitly',description,robots:{index:false,follow:false},referrer:'no-referrer',openGraph:{title:x.title,description,url,siteName:'Waitly',type:'website',images:[{url:url+'/image',width:1200,height:630}]},twitter:{card:'summary_large_image',title:x.title,description,images:[url+'/image']}};
}
export default async function Page({params}){const {id}=await params;const x=await readPublicVisual(id);if(!x)notFound();return <PublicExperience experience={x}/>}
