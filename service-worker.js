const CACHE_NAME = 'ibn-hean-pwa-v10';
const BASE = self.registration.scope;
const HOME = new URL('index.html', BASE).href;
const SHELL = ['index.html','manifest.json','icons/icon-192.png','icons/icon-512.png'];
const BASE_URL = new URL(BASE);
const HOME_URL = new URL(HOME);
const pushReady = typeof self.registration.showNotification === 'function';

function isHome(value) {
  try {
    const u = new URL(value);
    return u.origin === BASE_URL.origin && (u.pathname === BASE_URL.pathname || u.pathname === HOME_URL.pathname);
  } catch { return false; }
}
function publicAsset(value) {
  try {
    const u = new URL(value);
    return SHELL.slice(1).some(p => new URL(p, BASE).href === u.href) ||
      (u.origin === 'https://www.gstatic.com' && u.pathname.startsWith('/firebasejs/10.12.5/')) ||
      (u.origin === 'https://fonts.googleapis.com' && u.pathname === '/css2') ||
      (u.origin === 'https://fonts.gstatic.com' && u.pathname.startsWith('/s/'));
  } catch { return false; }
}
async function fetchTimed(request, ms=10000, options={}) {
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),ms);
  try { return await fetch(request,{...options,signal:controller.signal}); }
  finally { clearTimeout(timer); }
}
async function getCachedHome() {
  try {
    const cache=await caches.open(CACHE_NAME);
    const response=await cache.match(HOME);
    if (response) return response;
    // If a new install failed to download the shell, retain the previous public shell.
    for (const key of (await caches.keys()).filter(k=>/^ibn-hean-pwa-v\d+$/.test(k)).reverse()) {
      if (key===CACHE_NAME) continue;
      const previous=await (await caches.open(key)).match(HOME);
      if (previous) return previous;
    }
  } catch {}
  return null;
}
async function saveHome(response) {
  if (!response || !response.ok || !isHome(response.url) ||
      !(response.headers.get('content-type')||'').includes('text/html')) return;
  const copy = response.clone();
  await (await caches.open(CACHE_NAME)).put(HOME,copy);
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    await Promise.allSettled(SHELL.map(async path => {
      const url=new URL(path,BASE).href;
      const response=await fetchTimed(new Request(url,{cache:'reload'}),8000);
      if (path==='index.html') await saveHome(response);
      else if (response.ok) await (await caches.open(CACHE_NAME)).put(url,response);
    }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    try {
      const cache=await caches.open(CACHE_NAME);
      // Only delete previous shell caches once the current version is safely cached.
      if (await cache.match(HOME)) {
        await Promise.all((await caches.keys()).filter(k=>k!==CACHE_NAME && /^ibn-hean-pwa-v\d+$/.test(k)).map(k=>caches.delete(k)));
      }
    } catch {}
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const r=event.request;
  if (r.method!=='GET') return;
  if (r.mode==='navigate' && isHome(r.url)) {
    // Open the saved public UI immediately; refresh for the next opening in the background.
    const fresh=fetchTimed(r,10000,{cache:'no-cache'}).catch(()=>null);
    event.waitUntil(fresh.then(response=>saveHome(response)).catch(()=>{}));
    event.respondWith((async()=>{
      const cached=await getCachedHome();
      if(cached) return cached;
      const response=await fresh;
      if(response && response.ok) return response;
      return new Response('<!doctype html><html lang="ar" dir="rtl"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ابن حيان</title><body style="background:#FDF5E6;color:#1f1f1f;font-family:system-ui;padding:35px"><h1>مجتمع طلاب ابن حيان</h1><p>تعذر تحميل التطبيق. تحقق من الاتصال بالإنترنت ثم أعد المحاولة.</p><button onclick="location.reload()">إعادة المحاولة</button></body></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8'}});
    })());
    return;
  }
  // Only public, static SDK/font/icons are cached; never database, OAuth or notification requests.
  if (publicAsset(r.url)) {
    event.respondWith((async()=>{
      let cache;
      try { cache=await caches.open(CACHE_NAME); const cached=await cache.match(r); if(cached)return cached; } catch {}
      const response=await fetch(r);
      if(cache && (response.ok || response.type==='opaque')){
        try { await cache.put(r,response.clone()); } catch {}
      }
      return response;
    })());
  }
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
