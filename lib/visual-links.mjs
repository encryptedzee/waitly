// Public promotional pages are explicitly opt-in. Private response links never acquire metadata.
const labels=Object.freeze({offer:'Express interest',service:'Book a service',job:'Apply now',find_work:'Get in touch',community:'Join the initiative',event:'Register now',survey:'Start survey',feedback:'Share feedback',poll:'Vote now'});
export const actionLabel=kind=>labels[kind]||'Respond now';
export function validateVisualOptions(raw){
 if(raw.publicPreview!==undefined&&typeof raw.publicPreview!=='boolean')throw Error('Invalid public preview selection.');
 const label=typeof raw.actionLabel==='string'?raw.actionLabel.trim():'';
 if(label.length>40)throw Error('Use an action label of up to 40 characters.');
 let url='';
 if(raw.actionUrl!==undefined&&raw.actionUrl!==''){
  if(typeof raw.actionUrl!=='string'||raw.actionUrl.length>500)throw Error('Enter a valid HTTPS website.');
  let parsed;try{parsed=new URL(raw.actionUrl)}catch{throw Error('Enter a valid HTTPS website.')}
  if(parsed.protocol!=='https:'||parsed.username||parsed.password||!parsed.hostname||parsed.hostname==='localhost'||!parsed.hostname.includes('.'))throw Error('Use a public HTTPS website without sign-in credentials.');
  url=parsed.href;
 }
 return {...(raw.publicPreview===true?{publicPreview:true}:{}),...(label?{actionLabel:label}:{}),...(url?{actionUrl:url}:{})};
}
export function publicVisualPath(id){return typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)?'/v/'+id:null}
export function visualShareUrl(origin,shares){
 const path=shares?.reusable===true&&shares?.publicPreview===true&&publicVisualPath(shares.id);
 return path?origin+path:origin+'/#o='+shares.guest;
}
export function previewDescription(value){return String(value||'').replace(/\s+/g,' ').trim().slice(0,180)}

// Use the explicitly configured deployment origin, never an untrusted request Host.
// Preview metadata must point to the preview, not to a production route not yet released.
export function resolveVisualOrigin(env={}){
 const candidates=env.VERCEL_ENV==='preview'?[env.WAITLY_PREVIEW_ORIGIN,env.VERCEL_BRANCH_URL&&'https://'+env.VERCEL_BRANCH_URL]:[env.WAITLY_PUBLIC_ORIGIN,env.WAITLY_PREVIEW_ORIGIN,env.VERCEL_PROJECT_PRODUCTION_URL&&'https://'+env.VERCEL_PROJECT_PRODUCTION_URL];
 for(const candidate of candidates){try{const url=new URL(candidate);if(url.protocol==='https:'&&!url.username&&!url.password&&url.pathname==='/'&&!url.search&&!url.hash)return url.origin}catch{}}
 return 'https://waitly-busy15.vercel.app';
}

export function isExplicitPublicVisual(id,presentation,shares){
 return publicVisualPath(id)!==null&&presentation?.publicPreview===true&&shares?.publicPreview===true&&shares?.reusable===true&&shares?.id===id;
}

// Do not offer a second response while browser status is loading or after submission.
export function responseActionAvailable(survey,state,link){return Boolean(survey?.open&&survey.submitted!==true&&state?.link===link&&state.ready===true&&state.done!==true)}
