// Answers from the saved copy straight away and fetches a fresh one for next time.
// Raise the number with every change you publish, so phones fetch the new files as a set.
const SAVED = 'pie-trail-10'
const FILES = [
  './',
  'style.css',
  'app.js',
  'saving.js',
  'stops.js',
  'tell.js',
  'trail.js',
  'manifest.webmanifest',
  'fonts/fraunces-latin.woff2',
  'fonts/inter-latin.woff2',
  'fonts/inter-latin-ext.woff2',
  'art/pie.svg',
  'art/kiwi.svg',
  'art/icon-180.png',
  'art/icon-192.png',
  'art/icon-512.png',
  'art/icon-512-round.png',
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `art/stop-${n}.svg`),
  'hospital/',
  'hospital/stops.js',
  'hospital/manifest.webmanifest',
]

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(caches.open(SAVED).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith('pie-trail-') && name !== SAVED).map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  event.respondWith(
    caches.open(SAVED).then(async (cache) => {
      const saved = await cache.match(request, { ignoreSearch: true })
      const fresh = fetch(request).then((response) => {
        if (response.ok) cache.put(request.url.split('?')[0], response.clone())
        return response
      })
      if (!saved) return fresh
      event.waitUntil(fresh.catch(() => {}))
      return saved
    })
  )
})
