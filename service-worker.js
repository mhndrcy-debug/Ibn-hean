const CACHE_NAME = 'ibn-hean-pwa-v3';
const BASE = self.registration.scope;
const HOME = new URL('index.html', BASE).href;
const SHELL = ['index.html','manifest.json','icons/icon-192.png','icons/icon-512.png'];
let messagingReady = false;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // A missing icon or manifest must not prevent the worker from activating.
    await Promise.allSettled(SHELL.map(path => cache.add(new Request(new URL(path, BASE), {cache:'reload'}))));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => /^ibn-hean-pwa-v[12]$/.test(key)).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const r=event.request;
  if (r.method !== 'GET' || r.mode !== 'navigate' || !r.url.startsWith(BASE)) return;
  event.respondWith((async () => {
    try {
      const response=await fetch(r);
      if (response.ok && [BASE,HOME].includes(new URL(r.url).origin + new URL(r.url).pathname)) {
        const cache=await caches.open(CACHE_NAME);
        await cache.put(HOME,response.clone());
      }
      return response;
    } catch {
      return await caches.match(HOME) || new Response('Connection unavailable', {status:503,headers:{'Content-Type':'text/plain'}});
    }
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type === 'IBN_PUSH_STATUS') {
    event.ports[0]?.postMessage({version:'ibn-push-v3',messagingReady});
  }
});

try {
  importScripts('https://www.gstatic.com/firebasejs/10.12.5/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/10.12.5/firebase-messaging-compat.js');
  firebase.initializeApp({
      apiKey: "AIzaSyBWWu9xvaSdTySdYcZwAepGk594Y2nB_jI",
      authDomain: "ibn-hean.firebaseapp.com",
      projectId: "ibn-hean",
      storageBucket: "ibn-hean.firebasestorage.app",
      messagingSenderId: "644052660238",
      appId: "1:644052660238:web:8796350ebaeac4c9540c5f",
      measurementId: "G-M3XSDHCW7F"
    });
  const messaging=firebase.messaging();
  messaging.onBackgroundMessage(payload => {
    if (payload.notification) return; // FCM handles notification payloads.
    return self.registration.showNotification(payload.data?.title || 'مجتمع طلاب ابن حيان',{
      body:payload.data?.body || 'لديك تحديث جديد',
      icon:new URL('icons/icon-192.png', BASE).href, dir:'rtl',lang:'ar'
    });
  });
  messagingReady=true;
} catch(e) {
  // Keep installation usable even when Firebase's scripts cannot load.
  console.warn('FCM worker setup failed:',e.name);
}
