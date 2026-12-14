// Bei jeder neuen Version hochzählen, dann erscheint in der App "Neue Version verfügbar".
const VERSION='astwerk-2';
const FILES=['./','index.html','app.js','manifest.json','icon.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(VERSION).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('astwerk-')&&n!==VERSION).map(n=>caches.delete(n)))).then(()=>clients.claim())));
self.addEventListener('message',e=>{if(e.data==='skip')skipWaiting()});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(caches.open(VERSION).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});
