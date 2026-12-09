/* Network-only: never cache private content. Push displays only generic text. */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>{let kind;try{kind=e.data?.json()?.kind}catch{}e.waitUntil(self.registration.showNotification('Waitly',{body:kind==='test'?'Device notifications are working.':'You have a new activity update. Open Waitly to review it.',icon:'/icon-192.png',tag:kind==='test'?'waitly-test':'waitly-update'}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{const target=new URL('/#workspace',self.location.origin).href;const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const w of windows){if(new URL(w.url).origin===self.location.origin){await w.navigate(target);return w.focus()}}return self.clients.openWindow(target)})())});
