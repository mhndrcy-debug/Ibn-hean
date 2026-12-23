const CACHE_NAME = 'ibn-hean-pwa-v8';
const BASE = self.registration.scope;
const HOME = new URL('index.html', BASE).href;
const SHELL = ['index.html','manifest.json','icons/icon-192.png','icons/icon-512.png'];
const pushReady = typeof self.registration.showNotification === 'function';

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
    await Promise.all(keys.filter(key => /^ibn-hean-pwa-v[1234567]$/.test(key)).map(key => caches.delete(key)));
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
    event.ports[0]?.postMessage({version:'ibn-push-v8',pushReady});
  }
});

// FCM uses standard Web Push behind the scenes. Handle delivery directly
// so the worker can run without downloading or initializing an external SDK.
function scopedTarget(value) {
  try {
    const url = new URL(typeof value === 'string' && value ? value : HOME, BASE);
    return url.origin === new URL(BASE).origin && url.href.startsWith(BASE) ? url.href : HOME;
  } catch { return HOME; }
}
function messageText(...values) {
  return values.find(value => typeof value === 'string' && value.trim()) || '';
}
self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data?.json() || {}; } catch {}
  const title = messageText(payload.notification?.title, payload.data?.title, payload.title, 'مجتمع طلاب ابن حيان');
  const body = messageText(payload.notification?.body, payload.data?.body, payload.body, 'لديك تحديث جديد');
  const target = scopedTarget(payload.fcmOptions?.link || payload.fcm_options?.link || payload.notification?.click_action || payload.data?.link);
  event.waitUntil(self.registration.showNotification(title, {
    body, icon: new URL('icons/icon-192.png', BASE).href,
    dir: 'rtl', lang: 'ar',
    ...(typeof payload.data?.notificationId === 'string' ? {tag:'ibn-'+(payload.data.kind||'event')+'-'+payload.data.notificationId} : {}),
    data: {target}
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = scopedTarget(event.notification.data?.target);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type:'window', includeUncontrolled:true});
    const exact = windows.find(client => client.url === target);
    if (exact) return exact.focus();
    const existing = windows.find(client => client.url.startsWith(BASE));
    if (existing && target === HOME) return existing.focus();
    if (existing && 'navigate' in existing) {
      const moved = await existing.navigate(target);
      if (moved) return moved.focus();
    }
    return self.clients.openWindow(target);
  })());
});
