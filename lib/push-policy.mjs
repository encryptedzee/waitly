const hosts=new Set(['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com','wns2-par02p.notify.windows.com']);
export function validEndpoint(value){
 if(typeof value!=='string'||value.length>2048)return false;
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&(hosts.has(u.hostname)||u.hostname.endsWith('.push.apple.com')||u.hostname.endsWith('.notify.windows.com'))&&u.pathname!=='/'}catch{return false}
}
function key(s,length){if(typeof s!=='string'||!/^[A-Za-z0-9_-]+$/.test(s))return false;const b=Buffer.from(s,'base64url');return b.length===length&&b.toString('base64url')===s}
export function validSubscription(s){return validEndpoint(s?.endpoint)&&key(s?.keys?.p256dh,65)&&key(s?.keys?.auth,16)&&Buffer.from(s.keys.p256dh,'base64url')[0]===4}
