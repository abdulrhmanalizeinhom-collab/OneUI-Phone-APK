export interface PWADiagnostics {
  manifestOk: boolean;
  manifestDetail: string;
  swRegistered: boolean;
  swControlling: boolean;
  cachedFilesCount: number;
  inIframe: boolean;
  isStandalone: boolean;
  isPrivatePreviewHost: boolean;
}

const CORE_OFFLINE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
];

export async function warmOfflineCache(): Promise<number> {
  if (typeof window === 'undefined' || !('caches' in window)) return 0;
  try {
    const cache = await caches.open('oneui-dialer-core-v1');
    await Promise.allSettled(
      CORE_OFFLINE_URLS.map(async (url) => {
        try {
          const res = await fetch(url, { credentials: 'include', cache: 'reload' });
          if (res.ok && res.type !== 'opaque') {
            await cache.put(url, res);
          }
        } catch {
          // ignore individual asset errors
        }
      })
    );
    const keys = await cache.keys();
    return keys.length;
  } catch {
    return 0;
  }
}

export async function runPWADiagnostics(): Promise<PWADiagnostics> {
  const inIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  const isPrivatePreviewHost = /ais-dev-/.test(window.location.hostname);

  let manifestOk = false;
  let manifestDetail = 'غير متاح';
  try {
    const res = await fetch('/manifest.webmanifest', { credentials: 'include' });
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && (ct.includes('json') || ct.includes('manifest'))) {
      const json = (await res.json()) as { name?: string; icons?: unknown[] };
      if (json.name && Array.isArray(json.icons) && json.icons.length >= 2) {
        manifestOk = true;
        manifestDetail = `صالح (${json.icons.length} أيقونات)`;
      } else {
        manifestDetail = 'بيانات الملف ناقصة';
      }
    } else {
      manifestDetail = `تعذر القراءة (${res.status})`;
    }
  } catch {
    manifestDetail = 'تعذر الاتصال بالملف';
  }

  let swRegistered = false;
  let swControlling = false;
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      swRegistered = Boolean(reg);
      swControlling = Boolean(navigator.serviceWorker.controller);
    } catch {
      // ignore
    }
  }

  let cachedFilesCount = 0;
  if ('caches' in window) {
    try {
      const names = await caches.keys();
      const counts = await Promise.all(
        names.map(async (name) => {
          const c = await caches.open(name);
          const keys = await c.keys();
          return keys.length;
        })
      );
      cachedFilesCount = counts.reduce((a, b) => a + b, 0);
    } catch {
      // ignore
    }
  }

  return {
    manifestOk,
    manifestDetail,
    swRegistered,
    swControlling,
    cachedFilesCount,
    inIframe,
    isStandalone,
    isPrivatePreviewHost,
  };
}
