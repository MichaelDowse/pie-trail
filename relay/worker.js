// The relay, a Cloudflare Worker. The trail tells it when a quote opens, and it notifies
// any phone that follows along from the private page.
//
// It needs a D1 database bound as DB, and makes everything else itself: the tables, the
// keys, and the private page's address, which is in the settings table under "page".

const TRAIL = 'https://pietrail.dowse.nz'
const TOWNS = ['Havelock', 'Hanmer Springs', 'Methven', 'Lake Tekapo', 'Wānaka', 'Arrowtown', 'Te Anau', 'Invercargill']
const DAY = 24 * 60 * 60 * 1000
const MOST_IN_A_DAY = 20 // anybody can find the address, so don't let them keep a phone buzzing

export default {
  async fetch(request, env, ctx) {
    const { DB } = env
    const trail = env.TRAIL ?? TRAIL
    const { pathname, origin } = new URL(request.url)
    await prepare(DB)

    if (pathname === '/opened') return withCors(await opened(request, DB, ctx, trail), trail)

    const page = await setting(DB, 'page', () => base64url(crypto.getRandomValues(new Uint8Array(18))))
    if (pathname === `/${page}`) return Response.redirect(`${origin}/${page}/`, 301)
    if (!pathname.startsWith(`/${page}/`)) return new Response('Not found', { status: 404 })

    const keys = await setting(DB, 'keys', makeKeys)
    switch (`${request.method} ${pathname.slice(page.length + 2)}`) {
      case 'GET ':
        return privately(followPage(trail, keys.public), 'text/html')
      case 'GET manifest.webmanifest':
        return privately(manifest(trail), 'application/manifest+json')
      case 'GET sw.js':
        return privately(worker(trail), 'text/javascript')
      case 'GET list':
        return privately(JSON.stringify(await list(DB)), 'application/json')
      case 'POST phone':
        return addPhone(request, DB, keys)
      default:
        return new Response('Not found', { status: 404 })
    }
  },
}

/* What the trail sends */

async function opened(request, DB, ctx, trail) {
  if (request.method !== 'POST') return new Response(null, { status: 405 })
  if (request.headers.get('Origin') !== trail) return new Response(null, { status: 403 })

  const { id, stop, at } = await request.json().catch(() => ({}))
  const town = Number.isInteger(stop) && TOWNS[stop - 1]
  if (!town || !/^[\w-]{8,64}$/.test(id) || !Date.parse(at)) return new Response(null, { status: 400 })

  const now = Date.now()
  const { today } = await DB.prepare('SELECT count(*) AS today FROM opened WHERE heard_at > ?').bind(now - DAY).first()
  if (today >= MOST_IN_A_DAY) return new Response(null, { status: 429 })

  // A phone that never got its answer sends again, so the same one can come twice.
  const openedAt = Math.min(Date.parse(at), now)
  const { meta } = await DB.prepare('INSERT OR IGNORE INTO opened (id, stop, opened_at, heard_at) VALUES (?, ?, ?, ?)').bind(id, stop, openedAt, now).run()
  if (meta.changes) ctx.waitUntil(notifyAll(DB, { title: `${town} quote opened`, body: sayWhen(openedAt), tag: id }))
  return new Response(null, { status: 204 })
}

function withCors(response, trail) {
  response.headers.set('Access-Control-Allow-Origin', trail)
  response.headers.set('Vary', 'Origin')
  return response
}

const nz = (options) => new Intl.DateTimeFormat('en-NZ', { timeZone: 'Pacific/Auckland', ...options })
const sayDay = (time) => nz({ day: 'numeric', month: 'short' }).format(time)

function sayWhen(time, now = Date.now()) {
  const clock = nz({ hour: 'numeric', minute: '2-digit', hour12: true }).format(time)
  return sayDay(time) === sayDay(now) ? clock : `${sayDay(time)}, ${clock}`
}

async function list(DB) {
  const { results } = await DB.prepare('SELECT stop, opened_at FROM opened ORDER BY opened_at DESC LIMIT 50').all()
  return results.map(({ stop, opened_at }) => ({ town: TOWNS[stop - 1], when: sayWhen(opened_at) }))
}

/* What it remembers */

let prepared = null

function prepare(DB) {
  prepared ??= DB.batch([
    DB.prepare('CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL)'),
    DB.prepare('CREATE TABLE IF NOT EXISTS opened (id TEXT PRIMARY KEY, stop INTEGER NOT NULL, opened_at INTEGER NOT NULL, heard_at INTEGER NOT NULL)'),
    DB.prepare('CREATE TABLE IF NOT EXISTS phones (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL)'),
  ]).catch((error) => {
    prepared = null
    throw error
  })
  return prepared
}

// Reads a setting, making it the first time. If two requests race, both use the first one saved.
async function setting(DB, name, make) {
  const read = () => DB.prepare('SELECT value FROM settings WHERE name = ?').bind(name).first()
  let row = await read()
  if (!row) {
    await DB.prepare('INSERT OR IGNORE INTO settings (name, value) VALUES (?, ?)').bind(name, JSON.stringify(await make())).run()
    row = await read()
  }
  return JSON.parse(row.value)
}

/* Notifying phones */

async function addPhone(request, DB, keys) {
  const { endpoint, keys: theirs } = await request.json().catch(() => ({}))
  if (!endpoint?.startsWith('https://') || !theirs?.p256dh || !theirs?.auth) return new Response(null, { status: 400 })

  const known = await DB.prepare('SELECT 1 FROM phones WHERE endpoint = ?').bind(endpoint).first()
  if (known) return new Response(null, { status: 204 })

  const phone = { endpoint, p256dh: theirs.p256dh, auth: theirs.auth }
  const response = await push(phone, { title: 'Notifications are on', body: 'The next one will be a quote opening.', tag: 'on' }, keys)
  if (!response.ok) return new Response(null, { status: 502 })
  await DB.prepare('INSERT OR IGNORE INTO phones (endpoint, p256dh, auth) VALUES (?, ?, ?)').bind(endpoint, phone.p256dh, phone.auth).run()
  return new Response(null, { status: 201 })
}

async function notifyAll(DB, message) {
  const keys = await setting(DB, 'keys', makeKeys)
  const { results } = await DB.prepare('SELECT * FROM phones').all()
  await Promise.all(
    results.map(async (phone) => {
      const response = await push(phone, message, keys)
      if (response.ok) return
      console.error('Push refused', response.status, await response.text())
      // The phone turned notifications off or deleted the page.
      if ([404, 410].includes(response.status)) await DB.prepare('DELETE FROM phones WHERE endpoint = ?').bind(phone.endpoint).run()
    })
  )
}

// Web Push: the message is encrypted for that one phone (RFC 8291) and signed (RFC 8292).
async function push({ endpoint, p256dh, auth }, message, keys) {
  return fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${await sign(new URL(endpoint).origin, keys.private)}, k=${keys.public}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String((7 * DAY) / 1000),
      Urgency: 'high',
    },
    body: await encrypt(JSON.stringify(message), unbase64url(p256dh), unbase64url(auth)),
  })
}

const EC = { name: 'ECDH', namedCurve: 'P-256' }
const SIGNING = { name: 'ECDSA', namedCurve: 'P-256' }
const text = new TextEncoder()

async function makeKeys() {
  const pair = await crypto.subtle.generateKey(SIGNING, true, ['sign', 'verify'])
  return {
    public: base64url(await crypto.subtle.exportKey('raw', pair.publicKey)),
    private: await crypto.subtle.exportKey('jwk', pair.privateKey),
  }
}

async function sign(audience, jwk) {
  const part = (data) => base64url(text.encode(JSON.stringify(data)))
  const claims = { aud: audience, exp: Math.floor((Date.now() + DAY / 2) / 1000), sub: TRAIL }
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part(claims)}`
  const key = await crypto.subtle.importKey('jwk', jwk, SIGNING, false, ['sign'])
  return `${unsigned}.${base64url(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text.encode(unsigned)))}`
}

async function encrypt(message, theirPublic, auth) {
  const ours = await crypto.subtle.generateKey(EC, true, ['deriveBits'])
  const ourPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ours.publicKey))
  const theirKey = await crypto.subtle.importKey('raw', theirPublic, EC, false, [])
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: theirKey }, ours.privateKey, 256)
  const salt = crypto.getRandomValues(new Uint8Array(16))

  const secret = await derive(shared, auth, join(text.encode('WebPush: info\0'), theirPublic, ourPublic), 32)
  const key = await derive(secret, salt, text.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await derive(secret, salt, text.encode('Content-Encoding: nonce\0'), 12)

  const aes = await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt'])
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, join(text.encode(message), [2]))
  const recordSize = [0, 0, 16, 0]
  return join(salt, recordSize, [ourPublic.length], ourPublic, new Uint8Array(sealed))
}

async function derive(secret, salt, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8))
}

function join(...parts) {
  const whole = new Uint8Array(parts.reduce((length, part) => length + part.length, 0))
  parts.reduce((offset, part) => (whole.set(part, offset), offset + part.length), 0)
  return whole
}

const base64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
const unbase64url = (string) => Uint8Array.from(atob(string.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

/* The private page */

const privately = (body, type) =>
  new Response(body, {
    headers: { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' },
  })

const manifest = (trail) =>
  JSON.stringify({
    name: 'Pie Trail Alerts',
    short_name: 'Pie Alerts',
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: '#F6EBD3',
    theme_color: '#E0A044',
    icons: [192, 512].map((size) => ({ src: `${trail}/art/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png' })),
  })

const worker = (trail) => `
self.addEventListener('push', (event) => {
  const { title, body, tag } = event.data.json()
  event.waitUntil(self.registration.showNotification(title, { body, tag, icon: '${trail}/art/icon-192.png' }))
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(([open]) => (open ? open.focus() : self.clients.openWindow('./')))
  )
})
`

const followPage = (trail, publicKey) => `<!doctype html>
<html lang="en-NZ">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Pie Trail Alerts</title>
<meta name="theme-color" content="#E0A044">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Pie Alerts">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="${trail}/art/icon-180.png">
<link rel="stylesheet" href="${trail}/style.css">
<style>
  .how button { width: 100%; margin-top: 16px; }
  .opened li { display: flex; justify-content: space-between; gap: 14px; padding: 12px 0; font-size: 17px; }
  .opened li::before { content: none; }
  .opened li span { padding: 0; color: var(--soft); }
</style>
</head>
<body>
<div class="awning" aria-hidden="true"></div>
<main class="saving">
  <h1>Pie Trail <span>Alerts</span></h1>
  <section class="how" aria-live="polite"></section>
  <section class="how opened" hidden><h2>Quotes opened</h2><p class="none">None yet.</p><ol></ol></section>
</main>
<script type="module">
const how = document.querySelector('.how')
const openedList = document.querySelector('.opened')
const show = (heading, words, button) => {
  how.innerHTML = '<h2></h2><p></p>' + (button ? '<button class="go" type="button"></button>' : '')
  how.querySelector('h2').textContent = heading
  how.querySelector('p').textContent = words
  if (button) Object.assign(how.querySelector('button'), { textContent: button, onclick: turnOn })
}

async function turnOn() {
  how.querySelector('button').disabled = true
  try {
    if ((await Notification.requestPermission()) !== 'granted') return start()
  } catch {
    return start()
  }
  check()
}

async function check() {
  show('Checking notifications…', '')
  const tooLong = new Promise((_, fail) => setTimeout(() => fail(new Error('Took too long')), 20000))
  try {
    await Promise.race([follow(), tooLong])
    show('Notifications are on', 'You’ll get one when somebody opens a quote on the pie trail. If they have no reception, it comes once they do.')
  } catch (error) {
    console.error(error)
    show('Notifications aren’t on yet', 'Check you have reception, then try again.', 'Try again')
  }
}

// Safe to repeat: the relay only welcomes a phone it hasn't met.
async function follow() {
  const { pushManager } = await navigator.serviceWorker.ready
  const phone = (await pushManager.getSubscription()) ?? (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: '${publicKey}' }))
  const response = await fetch('phone', { method: 'POST', body: JSON.stringify(phone) })
  if (!response.ok) throw new Error('The relay answered ' + response.status)
}

async function start() {
  if (!('PushManager' in window)) return show('Save this page to your home screen', 'Do it the same way as the trail, then open Pie Alerts from there to turn on notifications.')
  await navigator.serviceWorker.register('sw.js')
  if (Notification.permission === 'denied') return show('Notifications are blocked', 'Allow them for Pie Alerts in your phone’s settings, then open this again.')
  if (Notification.permission === 'default') return show('Know when a quote opens', 'Get a notification with the stop and the time.', 'Turn on notifications')
  check()
}

async function showOpened() {
  const response = await fetch('list').catch(() => null)
  if (!response?.ok) return
  const quotes = await response.json()
  openedList.hidden = false
  openedList.querySelector('.none').hidden = quotes.length > 0
  openedList.querySelector('ol').replaceChildren(
    ...quotes.map(({ town, when }) => {
      const row = document.createElement('li')
      row.append(Object.assign(document.createElement('b'), { textContent: town }), Object.assign(document.createElement('span'), { textContent: when }))
      return row
    })
  )
}

start()
showOpened()
document.addEventListener('visibilitychange', () => document.hidden || showOpened())
</script>
</body>
</html>`
