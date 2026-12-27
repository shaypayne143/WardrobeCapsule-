// Storage, backups and updates for the GitHub copy of the app.
// Everything is saved in this browser on this device. Nothing is sent anywhere.
{
const NAME='capsule-wardrobe',FILES=['./','index.html','local.js','manifest.webmanifest','icon-192.png','icon-512.png'];
const docs=new Map(),urls=new Map(),subs=new Set(),bus='BroadcastChannel' in self?new BroadcastChannel(NAME):null;
let idb;
const run=(store,mode,f)=>new Promise((ok,no)=>{const t=idb.transaction(store,mode),q=f(t.objectStore(store));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>no(t.error?.name==='QuotaExceededError'?{code:'quota_exceeded'}:{code:'unavailable'})});
const all=async store=>{const [k,v]=await Promise.all([run(store,'readonly',s=>s.getAllKeys()),run(store,'readonly',s=>s.getAll())]);return k.map((x,i)=>[x,v[i]])};
async function load(){const d=await all('docs'),f=await all('files');docs.clear();for(const [k,v] of d)docs.set(k,v);for(const [k,b] of f)if(!urls.has(k))urls.set(k,URL.createObjectURL(b))}
const opened=new Promise((ok,no)=>{const q=indexedDB.open(NAME,1);q.onupgradeneeded=()=>{q.result.createObjectStore('docs');q.result.createObjectStore('files')};q.onsuccess=()=>{idb=q.result;ok()};q.onerror=()=>no(q.error)}).then(load);
opened.then(()=>navigator.storage?.persist?.(),()=>{});
const fire=()=>subs.forEach(f=>f()),changed=()=>{fire();bus?.postMessage(1)};
// Another open copy saved something. A copy in the background must not touch the storage: the phone can
// pause it halfway, and that locks every other copy out for up to a minute. It catches up when it is seen again.
let stale=false;const refresh=()=>{stale=false;load().then(fire).catch(()=>{stale=true})};
if(bus)bus.onmessage=()=>{if(document.hidden)stale=true;else refresh()};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&stale)refresh()});
const meta={fromCache:false,hasPendingWrites:false},copy=o=>JSON.parse(JSON.stringify(o));
const snap=p=>({id:p.split('/').pop(),exists:docs.has(p),data:()=>docs.get(p),metadata:meta});
const put=async(p,d)=>{await run('docs','readwrite',s=>s.put(d,p));docs.set(p,d);changed()};
const merge=(a,b)=>{const o={...a};for(const k in b)o[k]=b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])?merge(o[k]||{},b[k]):b[k];return o};
const listen=(make,next)=>{const f=()=>next(make());subs.add(f);queueMicrotask(f);return()=>subs.delete(f)};
const db={doc:p=>({get:async()=>snap(p),set:d=>put(p,copy(d)),update:async d=>{if(!docs.has(p))throw{code:'invalid_argument'};return put(p,merge(docs.get(p),copy(d)))},delete:async()=>{await run('docs','readwrite',s=>s.delete(p));docs.delete(p);changed()},onSnapshot:n=>listen(()=>snap(p),n)}),
 collection:c=>({onSnapshot:n=>listen(()=>({docs:[...docs.keys()].filter(k=>k.startsWith(c+'/')).map(snap),metadata:meta}),n)})};
const save=async(id,b)=>{await run('files','readwrite',s=>s.put(b,id));if(urls.has(id))URL.revokeObjectURL(urls.get(id));urls.set(id,URL.createObjectURL(b))};
const assets={upload:async b=>{const id=crypto.randomUUID();await save(id,b);return{id}},delete:async id=>{await run('files','readwrite',s=>s.delete(id));if(urls.has(id))URL.revokeObjectURL(urls.get(id));urls.delete(id)}};
window.claude={use:async n=>{await opened;return n==='db'?db:n==='assets'?assets:null}};

// a backup file can come from anyone, so keep only the fields and types the app expects
const str=(v,n=500)=>typeof v==='string'?v.slice(0,n):'',list=(v,ok)=>Array.isArray(v)?v.filter(x=>typeof x==='string'&&ok(x)):[],num=v=>typeof v==='number'&&isFinite(v)?v:null,isDay=x=>/^\d{4}-\d\d-\d\d$/.test(x);
const clean={
items:d=>({type:str(d.type,20),colour:str(d.colour,20),name:str(d.name,80),shop:str(d.shop,60),size:str(d.size,20),price:num(d.price),qty:Number.isInteger(d.qty)&&d.qty>0&&d.qty<100?d.qty:1,prio:num(d.prio)||2,link:str(d.link,2000),notes:str(d.notes),status:d.status==='need'?'need':'have',photo:str(d.photo,80),back:str(d.back,80),...(Array.isArray(d.tags)?{tags:list(d.tags,x=>x.length<61)}:{}),wears:list(d.wears,isDay),created:num(d.created)||0}),
outfits:d=>({name:str(d.name,80)||'Outfit',occ:str(d.occ,60),...(Array.isArray(d.tags)?{tags:list(d.tags,x=>x.length<61)}:{}),items:list(d.items,()=>true),wears:list(d.wears,isDay),created:num(d.created)||0}),
settings:d=>({name:str(d.name,40),currency:['£','€','$'].includes(d.currency)?d.currency:'£',rail:d.rail!==false,...(Array.isArray(d.types)?{types:d.types.filter(t=>t&&/^my-[\w-]{1,16}$/.test(t.id)&&typeof t.name==='string').map(t=>({id:t.id,name:t.name.slice(0,40),cat:str(t.cat,20)}))}:{}),...(num(d.accent)?{accent:d.accent}:{}),...(Array.isArray(d.neutrals)?{neutrals:list(d.neutrals,()=>true)}:{})})};
const toData=b=>new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result);f.onerror=no;f.readAsDataURL(b)});
const toBlob=u=>{const m=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(u);if(!m)return null;return new Blob([Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0))],{type:m[1]})};
window.LOCAL={
url:id=>urls.get(id)||'',
latest:async()=>{const r=await fetch('version.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)throw Error('offline');const v=(await r.json()).version;if(!/^[\d.]{1,12}$/.test(v))throw Error('version');return v},
update:async v=>{const got=await Promise.all(FILES.map(async f=>{const r=await fetch(f,{cache:'reload'});if(!r.ok)throw Error('download');return[f,r]}));
 const page=await got.find(([f])=>f==='index.html')[1].clone().text();if(!page.includes(`VERSION='${v}'`))throw Error('wait');
 const c=await caches.open(NAME);for(const [f,r] of got)await c.put(f,r)},
backup:async d=>{await opened;const parts=[JSON.stringify({app:NAME,saved:d,docs:Object.fromEntries(docs)}).slice(0,-1)+',"photos":{'];let n=0;for(const [k,b] of await all('files'))parts.push((n++?',':'')+JSON.stringify(k)+':'+JSON.stringify(await toData(b)));parts.push('}}');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(parts,{type:'application/json'}));a.download=`wardrobe-backup-${d}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)},
restore:async f=>{let j;try{j=JSON.parse(await f.text())}catch{throw Error('format')}if(j?.app!==NAME||!j.docs||typeof j.docs!=='object')throw Error('format');
 for(const [k,u] of Object.entries(j.photos||{})){const b=typeof u==='string'&&/^[\w-]{1,80}$/.test(k)&&toBlob(u);if(b)await save(k,b)}
 let n=0;for(const [p,d] of Object.entries(j.docs)){const m=/^(items|outfits|settings)\/[\w-]{1,80}$/.exec(p);if(!m||!d||typeof d!=='object')continue;const v=clean[m[1]](d);await run('docs','readwrite',s=>s.put(v,p));docs.set(p,v);if(m[1]==='items')n++}changed();return n}};
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
}
