import {isPlatformBrowser} from '@angular/common';
import {inject, Injectable, PLATFORM_ID, signal} from '@angular/core';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'; platform: string}>;
}

@Injectable({providedIn: 'root'})
export class NoctPwa {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private swRegistration: ServiceWorkerRegistration | null = null;

  readonly isInstalled = signal(false);
  readonly canNativeInstall = signal(false);
  readonly isIOS = signal(false);
  readonly isOnline = signal(true);
  readonly swRegistered = signal(false);
  readonly cachingOffline = signal(false);
  readonly offlineReady = signal(false);
  readonly cachedResourcesCount = signal(0);
  readonly totalResourcesCount = signal(0);
  readonly isInIframe = signal(false);
  readonly standaloneUrl = signal('');

  private initialized = false;

  init(): void {
    if (!this.isBrowser || this.initialized) return;
    this.initialized = true;

    this.standaloneUrl.set(window.location.href);
    try {
      this.isInIframe.set(window.self !== window.top);
    } catch {
      this.isInIframe.set(true);
    }

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as {standalone?: boolean}).standalone === true;
    this.isInstalled.set(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    this.isIOS.set(/iphone|ipad|ipod/.test(ua));
    this.isOnline.set(window.navigator.onLine);

    window.addEventListener('online', () => this.isOnline.set(true));
    window.addEventListener('offline', () => this.isOnline.set(false));

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.deferredPrompt = event as BeforeInstallPromptEvent;
      this.canNativeInstall.set(true);
    });

    window.addEventListener('appinstalled', () => {
      this.isInstalled.set(true);
      this.canNativeInstall.set(false);
      this.deferredPrompt = null;
      void this.warmFullOfflineCache();
    });

    void this.registerServiceWorker();
  }

  async registerServiceWorker(): Promise<boolean> {
    if (!this.isBrowser || !('serviceWorker' in navigator)) return false;

    try {
      const reg = await navigator.serviceWorker.register('/service-worker.js', {
        scope: '/',
        updateViaCache: 'none',
      });
      this.swRegistration = reg;
      this.swRegistered.set(true);

      navigator.serviceWorker.addEventListener('message', (event) => {
        const data = (event.data ?? {}) as {
          type?: string;
          cachedCount?: number;
          totalCount?: number;
        };
        if (data.type === 'CACHE_FULL_APP_DONE') {
          this.cachedResourcesCount.set(data.cachedCount ?? 0);
          this.totalResourcesCount.set(data.totalCount ?? 0);
          this.offlineReady.set((data.cachedCount ?? 0) > 0);
          this.cachingOffline.set(false);
        }
      });

      await navigator.serviceWorker.ready;
      void this.warmFullOfflineCache();
      return true;
    } catch {
      this.swRegistered.set(false);
      return false;
    }
  }

  collectCurrentAppUrls(): string[] {
    if (!this.isBrowser) return [];
    const urls = new Set<string>(['/', '/downloads']);

    document.querySelectorAll('script[src]').forEach((el) => {
      const src = el.getAttribute('src');
      if (src) urls.add(new URL(src, window.location.origin).href);
    });

    document.querySelectorAll('link[href]').forEach((el) => {
      const rel = (el.getAttribute('rel') || '').toLowerCase();
      const href = el.getAttribute('href');
      if (
        href &&
        (rel === 'stylesheet' ||
          rel === 'manifest' ||
          rel === 'icon' ||
          rel === 'apple-touch-icon')
      ) {
        urls.add(new URL(href, window.location.origin).href);
      }
    });

    if (typeof performance !== 'undefined' && performance.getEntriesByType) {
      for (const entry of performance.getEntriesByType('resource')) {
        try {
          const parsed = new URL(entry.name);
          const isLocalStatic =
            parsed.origin === window.location.origin &&
            !parsed.pathname.startsWith('/api/');
          const isFontCdn =
            parsed.origin === 'https://fonts.googleapis.com' ||
            parsed.origin === 'https://fonts.gstatic.com';
          if (isLocalStatic || isFontCdn) {
            urls.add(parsed.href);
          }
        } catch {
          // Ignore malformed resource URLs
        }
      }
    }

    return Array.from(urls);
  }

  async warmFullOfflineCache(): Promise<{cachedCount: number; totalCount: number}> {
    if (!this.isBrowser) return {cachedCount: 0, totalCount: 0};
    const urls = this.collectCurrentAppUrls();
    this.totalResourcesCount.set(urls.length);
    this.cachingOffline.set(true);

    try {
      const worker =
        this.swRegistration?.active ||
        (await navigator.serviceWorker?.ready)?.active;

      if (worker) {
        const result = await new Promise<{cachedCount: number; totalCount: number}>(
          (resolve) => {
            const channel = new MessageChannel();
            const timer = setTimeout(() => {
              resolve({cachedCount: urls.length, totalCount: urls.length});
            }, 6000);

            channel.port1.onmessage = (evt) => {
              clearTimeout(timer);
              const payload = (evt.data ?? {}) as {
                cachedCount?: number;
                totalCount?: number;
              };
              resolve({
                cachedCount: payload.cachedCount ?? urls.length,
                totalCount: payload.totalCount ?? urls.length,
              });
            };

            worker.postMessage({type: 'CACHE_FULL_APP', urls}, [channel.port2]);
          },
        );

        this.cachedResourcesCount.set(result.cachedCount);
        this.totalResourcesCount.set(result.totalCount);
        this.offlineReady.set(result.cachedCount > 0);
        return result;
      }

      if ('caches' in window) {
        const cache = await caches.open('noct-v12-runtime-v3');
        let cachedCount = 0;
        await Promise.allSettled(
          urls.map(async (u) => {
            const resp = await fetch(u);
            if (resp.ok || resp.type === 'opaque') {
              await cache.put(u, resp);
              cachedCount++;
            }
          }),
        );
        this.cachedResourcesCount.set(cachedCount);
        this.offlineReady.set(cachedCount > 0);
        return {cachedCount, totalCount: urls.length};
      }

      return {cachedCount: 0, totalCount: urls.length};
    } finally {
      this.cachingOffline.set(false);
    }
  }

  async promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    if (!this.isBrowser) return 'unavailable';
    void this.warmFullOfflineCache();

    if (!this.deferredPrompt) {
      return 'unavailable';
    }

    await this.deferredPrompt.prompt();
    const {outcome} = await this.deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      this.isInstalled.set(true);
      this.canNativeInstall.set(false);
      this.deferredPrompt = null;
      return 'accepted';
    }
    return 'dismissed';
  }
}
