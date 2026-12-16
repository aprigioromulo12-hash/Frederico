const SHELL_CACHE = 'odominio-shell-v5';
const RUNTIME_CACHE = 'odominio-runtime-v5';

const CORE_PRECACHE_URLS = [
  '/',
  '/downloads',
  '/offline-bases.json',
  '/manifest.json',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/favicon.ico',
];

const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#070a0e" />
  <title>Ødominio — Modo Offline Local</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #070a0e;
      color: #e0f8e9;
      font-family: 'JetBrains Mono', 'Courier New', monospace;
      padding: 20px;
    }
    .card {
      max-width: 460px;
      border: 1px solid #00ff66;
      background: #0d131a;
      border-radius: 8px;
      padding: 24px;
      text-align: center;
    }
    h1 { color: #00ff66; font-size: 18px; margin: 0 0 10px; }
    p { color: #88b398; font-size: 13px; line-height: 1.5; margin: 0 0 18px; }
    button {
      background: #00ff66;
      color: #05080a;
      border: none;
      border-radius: 6px;
      padding: 10px 18px;
      font-weight: 700;
      font-family: inherit;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>Ødominio — Terminal Sem Conexão</h1>
    <p>Você está desconectado da rede e esta rota ainda não foi armazenada no cache local. Reconecte ou tente recarregar o shell principal.</p>
    <button onclick="window.location.href='/'">Tentar Recarregar Ødominio</button>
  </div>
</body>
</html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await Promise.allSettled(
        CORE_PRECACHE_URLS.map(async (url) => {
          try {
            const response = await fetch(new Request(url, { cache: 'reload' }));
            if (response && response.ok) {
              await cache.put(url, response.clone());
            }
          } catch {
            // Skip transient errors during offline/first-boot precache
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) =>
              (key.startsWith('odominio-') || key.startsWith('noct-v12-')) &&
              key !== SHELL_CACHE &&
              key !== RUNTIME_CACHE,
          )
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

function isCodeBundleRequest(url) {
  if (url.origin !== self.location.origin) return false;
  return /\.(js|mjs|css)(\?|$)/i.test(url.pathname);
}

function isStaticAssetRequest(url) {
  if (url.origin === self.location.origin) {
    return /\.(png|jpg|jpeg|svg|webp|ico|woff2?|json)$/i.test(
      url.pathname,
    );
  }
  return (
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com'
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never serve stale /api/* responses from cache; return structured offline JSON fallback
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) {
    if (url.pathname.startsWith('/api/download/')) {
      return;
    }
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(
            JSON.stringify({
              offline: true,
              error:
                'Sem conexão com a internet. Modo Offline local ativo — use comandos locais (!ajuda, !backup, !limpar) ou aguarde a reconexão.',
            }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json; charset=utf-8' },
            },
          ),
      ),
    );
    return;
  }

  // Navigation requests: network-first with cached app shell + offline HTML fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        try {
          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.ok) {
            await cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          const cached =
            (await cache.match(request, { ignoreVary: true })) ||
            (await cache.match('/', { ignoreVary: true }));
          if (cached) return cached;
          return new Response(OFFLINE_FALLBACK_HTML, {
            status: 503,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        }
      })(),
    );
    return;
  }

  // Never intercept Vite dev server / HMR modules
  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/@vite/') ||
      url.pathname.startsWith('/@fs/') ||
      url.pathname.startsWith('/__'))
  ) {
    return;
  }

  // Code bundles (.js/.mjs/.css): network-first so updated Angular chunks never clash with new SSR HTML
  if (isCodeBundleRequest(url)) {
    event.respondWith(
      (async () => {
        const runtimeCache = await caches.open(RUNTIME_CACHE);
        try {
          const response = await fetch(request);
          if (response && response.ok) {
            await runtimeCache.put(request, response.clone());
          }
          return response;
        } catch {
          const cached =
            (await runtimeCache.match(request, { ignoreVary: true })) ||
            (await runtimeCache.match(url.href, { ignoreVary: true }));
          return (
            cached ||
            new Response('', {
              status: 504,
              statusText: 'Offline Bundle Unavailable',
            })
          );
        }
      })(),
    );
    return;
  }

  // Static images, fonts, manifest & icons: stale-while-revalidate
  if (isStaticAssetRequest(url)) {
    event.respondWith(
      (async () => {
        const runtimeCache = await caches.open(RUNTIME_CACHE);
        const shellCache = await caches.open(SHELL_CACHE);
        const cached =
          (await runtimeCache.match(request, { ignoreVary: true })) ||
          (await shellCache.match(request, { ignoreVary: true })) ||
          (await runtimeCache.match(url.href, { ignoreVary: true }));

        const networkPromise = fetch(request)
          .then(async (response) => {
            if (response && (response.ok || response.type === 'opaque')) {
              await runtimeCache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }

        const netResp = await networkPromise;
        return (
          netResp ||
          new Response('', {
            status: 504,
            statusText: 'Offline Asset Unavailable',
          })
        );
      })(),
    );
  }
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'CACHE_FULL_APP') {
    const extraUrls = Array.isArray(data.urls) ? data.urls : [];
    const targets = Array.from(new Set([...CORE_PRECACHE_URLS, ...extraUrls]));

    event.waitUntil(
      (async () => {
        const shellCache = await caches.open(SHELL_CACHE);
        const runtimeCache = await caches.open(RUNTIME_CACHE);
        let cachedCount = 0;

        await Promise.allSettled(
          targets.map(async (targetUrl) => {
            try {
              const parsed = new URL(targetUrl, self.location.origin);
              const isSameOrigin = parsed.origin === self.location.origin;
              let res = null;
              try {
                res = await fetch(
                  new Request(parsed.href, {
                    cache: 'no-cache',
                    mode: isSameOrigin ? 'same-origin' : 'cors',
                  }),
                );
              } catch {
                if (!isSameOrigin) {
                  res = await fetch(
                    new Request(parsed.href, { mode: 'no-cors' }),
                  );
                }
              }
              if (res && (res.ok || res.type === 'opaque')) {
                const targetCache = CORE_PRECACHE_URLS.includes(targetUrl)
                  ? shellCache
                  : runtimeCache;
                await targetCache.put(parsed.href, res.clone());
                cachedCount++;
              }
            } catch {
              // Skip unreachable external resource
            }
          }),
        );

        const payload = {
          type: 'CACHE_FULL_APP_DONE',
          cachedCount,
          totalCount: targets.length,
        };

        if (event.ports && event.ports[0]) {
          event.ports[0].postMessage(payload);
        }

        const clients = await self.clients.matchAll({
          includeUncontrolled: true,
        });
        for (const client of clients) {
          client.postMessage(payload);
        }
      })(),
    );
  }
});
