/**
 * Guitar Fretboard Tone Studio - Service Worker (v2)
 * 古いキャッシュの自動削除と、オフライン・起動時の確実なフォールバックを提供します。
 */

const CACHE_NAME = 'fretboard-studio-v2';

// キャッシュするローカルおよび外部CDNリソース
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  'https://cdn.tailwindcss.com',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap',
  'https://cdnjs.cloudflare.com/ajax/libs/tone/14.8.49/Tone.js'
];

// インストール時にアセットをキャッシュし、待機せず即座に有効化
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        ASSETS_TO_CACHE.map((url) =>
          cache.add(url).catch((err) => {
            console.warn('[SW] Failed to cache asset:', url, err);
          })
        )
      );
    }).then(() => self.skipWaiting())
  );
});

// 有効化時に古いバージョンのキャッシュ（v1など）をすべて削除
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    }).then(() => self.clients.claim())
  );
});

// フェッチ戦略: ネットワーク優先 ＋ キャッシュフォールバック（起動失敗を防止）
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  // ページ遷移（HTML本体）の読み込みは常に最新ネットワークを優先し、失敗時のみキャッシュへ
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return networkResponse;
        })
        .catch(() => caches.match('./index.html') || caches.match('./'))
    );
    return;
  }

  // その他のアセット（CSS/JS/フォント等）はキャッシュ優先＋バックグラウンド更新
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          if (
            networkResponse &&
            (networkResponse.status === 200 || networkResponse.type === 'opaque')
          ) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseClone);
            });
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});
