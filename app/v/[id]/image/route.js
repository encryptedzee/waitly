import {ImageResponse} from 'next/og';
import {readPublicVisual,publicPhoto} from '../../../../lib/public-visual.mjs';
import {previewDescription,actionLabel} from '../../../../lib/visual-links.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(req,{params}){
 const {id}=await params;const x=await readPublicVisual(id);if(!x)return new Response('Not found',{status:404});
 const photo=publicPhoto(x.presentation);
 return new ImageResponse(<div style={{width:'100%',height:'100%',display:'flex',background:'#f1eaff',padding:44,fontFamily:'sans-serif',color:'#23163c',alignItems:'center',gap:32}}><div style={{display:'flex',flexDirection:'column',width:photo?'56%':'100%',gap:22}}><div style={{display:'flex',alignItems:'center',gap:12,fontSize:36,fontWeight:700,color:'#6031c4'}}><div style={{display:'flex',gap:6,transform:'rotate(38deg)'}}><div style={{width:14,height:36,borderRadius:8,background:'#9669ef'}}/><div style={{width:14,height:36,borderRadius:8,background:'#6330d7'}}/></div>Waitly</div><div style={{fontSize:54,fontWeight:700,lineHeight:1.1,display:'flex',maxWidth:'100%',overflow:'hidden'}}>{x.title.slice(0,100)}</div><div style={{fontSize:26,color:'#534564',display:'flex',lineHeight:1.3,maxHeight:140,overflow:'hidden'}}>{previewDescription(x.description)}</div><div style={{display:'flex',alignSelf:'flex-start',borderRadius:16,background:'#6330d7',color:'#fff',fontSize:28,padding:'16px 24px'}}>{x.presentation.actionLabel||actionLabel(x.presentation.kind)} →</div></div>{photo&&<div style={{display:'flex',width:'44%',height:500,borderRadius:24,overflow:'hidden'}}><img src={photo} width="480" height="500" style={{objectFit:'cover'}}/></div>}</div>,{width:1200,height:630,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
}
