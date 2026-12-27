// Keeps the app working offline. The app changes only when "Update" is tapped in Settings.
const NAME='capsule-wardrobe',FILES=['./','index.html','local.js','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(NAME).then(async c=>{if(!await c.match('index.html'))await c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))}).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url),font=/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
if(e.request.method!=='GET'||(u.origin!==location.origin&&!font)||u.pathname.endsWith('/version.json')||e.request.cache==='reload')return;
e.respondWith(caches.open(NAME).then(async c=>{const key=e.request.mode==='navigate'?'index.html':e.request,hit=await c.match(key);if(hit)return hit;const r=await fetch(e.request);if(r.ok)c.put(key,r.clone());return r}))});
