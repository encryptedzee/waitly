'use client';
import {editorialPhoto,photoUrl} from '../lib/editorial-photos.mjs';
// Keep the existing component contract; imagery is now photographic, not simulated UI.
export default function ExperienceArt({kind='survey',hero=false,sector,large=false}){
 const p=editorialPhoto(hero?'hero':kind,sector);
 const big=hero||large;
 return <span className={'fx-art fx-real-photo '+(hero?'fx-photo-hero':'')} aria-hidden="true"><img src={photoUrl(p,big?1200:640)} srcSet={[320,640,900,1200,1600].map(w=>photoUrl(p,w)+' '+w+'w').join(', ')} sizes={hero?'(max-width: 760px) 100vw, 45vw':large?'(max-width: 760px) 100vw, 50vw':'(max-width: 760px) 46vw, 33vw'} alt="" loading={hero?'eager':'lazy'} fetchPriority={hero?'high':'auto'} decoding="async" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.style.visibility='hidden'}}/></span>
}
