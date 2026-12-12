const C='ozetquiz-v25';
const FILES=['./','index.html','engine.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','libs/pdf.min.js','libs/pdf.worker.min.js','libs/jszip.min.js','libs/xlsx.full.min.js','libs/supabase.js','libs/mp4-muxer.js','members.js','config.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
// önce internet (güncel sürüm), yoksa kayıtlı kopya
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const u=new URL(e.request.url),fresh=u.origin===location.origin&&/(\/|\.html|\.js|\.webmanifest)$/.test(u.pathname);
  e.respondWith((fresh?fetch(e.request.url,{cache:'no-cache',credentials:'same-origin'}):fetch(e.request)).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true})))});
