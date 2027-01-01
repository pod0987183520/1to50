const CACHE_NAME = '1to50-test-pwa-cache-v9.05';

const ASSETS_TO_CACHE = [
  'index.html',
  'style.css?v=test-9.05',
  'game.js?v=test-9.05',
  'manifest.json?v=test-9.05',
  'z_img_app_192.png?v=test-9.05',
  'z_img_app_512.png?v=test-9.05',
  'z_img_line.png',
  'audio/praise_01.mp3?v=test-9.05',
  'audio/praise_02.mp3?v=test-9.05',
  'audio/praise_03.mp3?v=test-9.05',
  'audio/praise_04.mp3?v=test-9.05',
  'audio/halfway.mp3?v=test-9.05',
  'audio/almost_10.mp3?v=test-9.05',
  'audio/almost_5.mp3?v=test-9.05',
  'audio/complete.mp3?v=test-9.05'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS_TO_CACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache.startsWith('1to50-test-pwa-cache-') && cache !== CACHE_NAME) {
            return caches.delete(cache);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = event.request.url;

  if (url.includes('script.google.com') ||
      url.includes('googleusercontent.com') ||
      url.includes('googleapis.com') ||
      !url.startsWith(self.location.origin)) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200) {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return response;
      })
      .catch(() => {
        return caches.match(event.request);
      })
  );
});
