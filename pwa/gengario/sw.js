const C='gengario-144f3455',F=["./", "app.js", "cordova.js", "cordova_plugins.js", "font/marca.woff2", "icon-192.png", "icon-512.png", "img/fin.webp", "img/hoy.webp", "img/marca.webp", "img/nueva.webp", "img/pixel.webp", "img/risa.webp", "img/semana.webp", "img/todas.webp", "index.html", "manifest.webmanifest", "registrar.js", "sync.js"];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('gengario-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||!u.href.startsWith(self.registration.scope))return;
e.respondWith(fetch(e.request).catch(()=>caches.match(e.request,{ignoreSearch:true})))});
