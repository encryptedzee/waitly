'use client';
import {useState} from 'react';
import {shareDestinations,shareMessage} from '../lib/share-channels.mjs';
export default function ShareChannels({url,onCopy,copied}){
 const [error,setError]=useState('');
 const d=shareDestinations(url);
 return <div className="share-channels"><div className="channel-panel"><h3>Share your link</h3><p className="fine">Choose a private conversation. Anyone with this link can access its assigned response.</p><div className="channel-grid"><a className="button secondary small" href={d.whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp</a><a className="button secondary small" href={d.email}>Email</a><a className="button secondary small" href={d.telegram} target="_blank" rel="noopener noreferrer">Telegram</a><a className="button secondary small" href={d.sms}>SMS</a><button type="button" className="button secondary small" onClick={async()=>{setError('');if(!navigator.share){setError('Device sharing is unavailable. Choose a channel or copy the link.');return}try{await navigator.share({title:'Waitly — Outcome link',text:shareMessage(url)})}catch(e){if(e.name!=='AbortError')setError('Sharing failed. Choose another channel.')}}}>More apps</button></div>{error&&<p role="status" className="fine">{error}</p>}<button type="button" className="button secondary small" onClick={onCopy}>{copied?'Copied ✓':'Copy link'}</button><p className="fine">Messages open in your selected app. Waitly does not send them automatically.</p></div></div>
}
