const CACHE_NAME = 'ibn-hean-pwa-v2';
const APP_SHELL = ['./', './index.html', './manifest.json', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

// Network-first for pages so Firebase-connected app code stays current.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        const cache = await caches.open(CACHE_NAME);
        cache.put('./index.html', response.clone());
        return response;
      } catch {
        return (await caches.match('./index.html')) || (await caches.match('./'));
      }
    })());
  }
});

// Firebase handles notification payloads in the background.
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
const messaging = firebase.messaging();
messaging.onBackgroundMessage(payload => {
  if (payload.notification) return; // FCM already displays notification messages.
  return self.registration.showNotification(payload.data?.title || 'مجتمع طلاب ابن حيان', {
    body: payload.data?.body || 'لديك تحديث جديد', icon: './icons/icon-192.png', dir:'rtl', lang:'ar'
  });
});
