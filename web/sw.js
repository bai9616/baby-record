const cacheName='muse-baby-record-p0-v2-tinyjar';
const scope=new URL(self.registration.scope);
const shell=['./','./index.html','./manifest.webmanifest','./icon.svg',
  '../icons/tinyjar-32.png','../icons/tinyjar-180.png','../icons/tinyjar-192.png',
  '../icons/tinyjar-512.png','../icons/tinyjar-maskable-512.png','./vendor/feeding-backup.js'];
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(shell))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('muse-baby-record-p0-')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname)) return;
  if(!shell.some(p=>new URL(p,scope).pathname===url.pathname)) return;
  event.respondWith(caches.open(cacheName).then(async cache=>{
    try { return await fetch(event.request); } catch { return (await cache.match(event.request,{ignoreSearch:true}))||Response.error(); }
  }));
});
