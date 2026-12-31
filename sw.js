// Offline cache. Bump VERSION whenever app or content files change so phones pick up the update.
const VERSION = 'wayword-v73';
const AUDIO = 'wayword-audio';
const LANGS = ['pt-PT', 'es', 'fr', 'it', 'ru', 'ar-levantine', 'he', 'ja', 'ro'];
const PRECACHE = [
  './', 'index.html', 'css/style.css', 'js/app.js', 'js/data.js', 'js/store.js', 'js/speech.js', 'js/speak.js', 'js/voices.js', 'js/schedule.js', 'js/typecheck.js', 'js/plan.js', 'js/variants.js', 'js/sfx.js', 'js/karaoke.js', 'js/pieces.js',
  'js/sync.js', 'js/account.js', 'js/account-ui.js', 'js/config.js', 'privacy.html',
  'manifest.webmanifest', 'icons/icon.svg',
  'content/languages.json', 'content/concepts.json', 'content/categories.json', 'content/tiers.json',
  'content/scenarios.json', 'content/scenes.json', 'content/patterns.json', 'content/language-meta.json', 'content/flight.json',
  ...LANGS.map((c) => `content/lang/${c}.json`),
  ...LANGS.map((c) => `content/sounds/${c}.json`),
  'content/vocab.json', 'content/replies.json',
  ...LANGS.map((c) => `content/added/${c}.json`), 'content/added/crosscheck.json',
  ...LANGS.map((c) => `content/pron/${c}.json`),
  'content/sounds/pt-BR.json', 'content/added/pt-BR.json', // Brazilian Portuguese: all text is in added/ (draft_only)
];

self.addEventListener('install', (e) => {
  // cache: 'reload' skips the browser's HTTP cache, so a new version never mixes in an older file.
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== AUDIO).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Stale-while-revalidate: open instantly from cache, refresh in the background.
// Recordings live in their own cache that survives app updates ("Save for offline" keeps working).
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    caches.open(url.pathname.includes('/content/audio/') ? AUDIO : VERSION).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const network = fetch(req)
        .then((res) => { if (res.ok) cache.put(req, res.clone()); return res; })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
