// Cart Logic offline service worker.
// tool/build_web.sh fills in VERSION and the file lists at build time.
'use strict';

const VERSION = "2d42f1524fc1";
const CACHE = 'cartlogic-' + VERSION;
const CORE = ["./", ".last_build_id", "assets/AssetManifest.bin", "assets/AssetManifest.bin.json", "assets/FontManifest.json", "assets/NOTICES", "assets/assets/logo.png", "assets/assets/splash-stacked.png", "assets/fonts/MaterialIcons-Regular.otf", "assets/fonts/fallback/Roboto-Regular.ttf", "assets/packages/cupertino_icons/assets/CupertinoIcons.ttf", "assets/shaders/ink_sparkle.frag", "assets/shaders/stretch_effect.frag", "favicon.png", "flutter.js", "flutter_bootstrap.js", "icons/Icon-192.png", "icons/Icon-512.png", "icons/Icon-maskable-192.png", "icons/Icon-maskable-512.png", "icons/apple-touch-icon.png", "icons/splash.png", "index.html", "main.dart.js", "manifest.json", "version.json"];
// CanvasKit (the drawing engine) comes in two builds; the browser loads one.
const ENGINE_FULL = ["canvaskit/canvaskit.js", "canvaskit/canvaskit.wasm"];
const ENGINE_CHROMIUM = ["canvaskit/chromium/canvaskit.js", "canvaskit/chromium/canvaskit.wasm"];

function usesChromiumEngine() {
  return typeof ImageDecoder !== 'undefined' &&
    typeof Intl.v8BreakIterator !== 'undefined' &&
    typeof Intl.Segmenter !== 'undefined';
}

self.addEventListener('install', (event) => {
  const files = CORE.concat(usesChromiumEngine() ? ENGINE_CHROMIUM : ENGINE_FULL);
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(files.map((f) => new Request(f, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((n) => n.startsWith('cartlogic-') && n !== CACHE)
      .map((n) => caches.delete(n)));
    await self.clients.claim();
    const wins = await self.clients.matchAll({ type: 'window' });
    wins.forEach((c) => c.postMessage({ type: 'cl-offline-ready', version: VERSION }));
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Only this app's own files. Backup (Supabase) traffic goes straight out.
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(new URL('./', self.location).pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (req.mode === 'navigate') {
      // Always open the saved app, even with no signal.
      return (await cache.match('./')) || (await cache.match('index.html')) || fetch(req);
    }
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (e) {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
