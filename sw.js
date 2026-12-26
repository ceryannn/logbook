const CACHE = 'logbook-v166';
const LIBS = 'logbook-libs'; // harita verisi ve kütüphaneler: sürüm değişince silinmez, uçakta internetsiz de harita açılır
const FILES = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== LIBS && k !== 'share-inbox').map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Önce internetten dene (güncelleme gelsin), olmazsa önbellekten aç (uçakta da çalışsın)
self.addEventListener('fetch', e => {
  // Android "Paylaş" menüsünden gelen resim: önbelleğe koy, uygulamayı ?share=1 ile aç
  if (e.request.method === 'POST' && new URL(e.request.url).pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      try {
        const fd = await e.request.formData();
        const f = fd.getAll('image').find(x => x && x.size);
        if (f) { const c = await caches.open('share-inbox'); await c.put('shared-image', new Response(f, { headers: { 'Content-Type': f.type || 'image/jpeg' } })); }
      } catch (err) {}
      return Response.redirect(new URL('./?share=1', self.registration.scope).href, 303);
    })());
    return;
  }
  if (e.request.method !== 'GET') return;
  // Hava durumu (METAR) isteklerine karışma: her zaman canlı gelsin, eski kayıt gösterilmesin
  if (new URL(e.request.url).hostname.endsWith('aviationweather.gov')) return;
  e.respondWith(
    // Kendi dosyalarımız için tarayıcı önbelleğini atla: GitHub yeni sürümü yayınlayınca hemen gelsin
    (new URL(e.request.url).origin === self.location.origin
      ? fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
      : fetch(e.request))
      .then(r => { if (r.ok || r.type === 'opaque') { const copy = r.clone(); const same = new URL(e.request.url).origin === self.location.origin; caches.open(same ? CACHE : LIBS).then(c => c.put(e.request, copy)); } return r; })
      // İnternet yoksa önbellekten; sayfa açılışında bulunamazsa uygulamanın kendisi, diğer isteklerde hata (uygulama sayfası başka isteğe cevap olarak gitmesin)
      .catch(() => caches.match(e.request).then(r => r || (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
