const key='qinban-2.1'
const files=['./','index.html','app.js','style.css','manifest.webmanifest','icon.png','licenses.txt','c5-0.js','c5-1.js','c5-2.js','c5-3.js','c5-4.js','c5-5.js','c5-6.js','c5-7.js','c5-8.js','c5-9.js']
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(files.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('qinban-')&&k!==key).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
self.onfetch=e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
 e.respondWith(caches.open(key).then(c=>c.match(e.request,{ignoreSearch:true})).then(x=>x||fetch(e.request)))
}
