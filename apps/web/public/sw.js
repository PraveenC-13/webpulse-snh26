const CACHE_NAME = 'webpulse-runtime-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'PREFETCH_CRITICAL' || !Array.isArray(data.urls)) return;

  const headers = {};
  if (data.chaosSessionId) {
    headers['X-Chaos-Session'] = data.chaosSessionId;
  }

  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const url of data.urls) {
        try {
          const res = await fetch(url, { headers });
          if (res.ok) {
            await cache.put(url, res.clone());
          }
        } catch {
          // Ignore individual prefetch failure when already close to cliff
        }
      }
    }),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  // Only intercept requests opted into WebPulse SW caching so Baseline A/B testing stays clean
  const swHeader = req.headers.get('X-WebPulse-SW');
  if (swHeader !== '1') return;

  const strategy = req.headers.get('X-WebPulse-Cache') || 'swr';

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req.url);

      if (strategy === 'cache-first' && cached) {
        return cached;
      }

      if (strategy === 'swr' && cached) {
        event.waitUntil(
          fetch(req)
            .then((res) => {
              if (res.ok) return cache.put(req.url, res.clone());
              return undefined;
            })
            .catch(() => undefined),
        );
        return cached;
      }

      try {
        const res = await fetch(req);
        if (res.ok) {
          await cache.put(req.url, res.clone());
        }
        return res;
      } catch (err) {
        if (cached) return cached;
        throw err;
      }
    }),
  );
});
