const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
export const validRelayCode=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
export function parseRecipientHash(hash){const h=String(hash||'').replace(/^#/,'');const m=h.match(/^o=([A-Za-z0-9_-]{43})(?:&r=([a-fA-F0-9-]{36}))?$/);return m?{token:m[1],source:validRelayCode(m[2])?m[2].toLowerCase():null}:null}
export function relayUrl(origin,token,code,publicPreviewId){if(!tokenPattern.test(token)||!validRelayCode(code))throw Error('Invalid Relay link');if(typeof publicPreviewId==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(publicPreviewId))return origin+'/v/'+publicPreviewId+'?r='+encodeURIComponent(code);return origin+'/#o='+token+'&r='+code}
