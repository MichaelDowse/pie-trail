import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { stops } from '../stops.js'

const TRAIL = 'https://pietrail.dowse.nz'
const RELAY = 'https://relay.test'

// The parts of Cloudflare's D1 that the relay uses.
function database() {
  const db = new DatabaseSync(':memory:')
  const prepare = (sql, values = []) => ({
    bind: (...more) => prepare(sql, more),
    first: async () => db.prepare(sql).get(...values) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...values) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...values).changes) } }),
  })
  return { prepare, batch: (all) => Promise.all(all.map((statement) => statement.run())) }
}

// A relay of its own for each test, and a stand-in for Apple's and Google's push services.
async function relay() {
  const { default: worker } = await import(`./worker.js?${crypto.randomUUID()}`)
  const env = { DB: database() }
  const later = []
  const pushes = []
  const service = { status: 201 }
  globalThis.fetch = async (url, options) => {
    pushes.push({ url, ...options })
    return new Response(null, { status: service.status })
  }
  const ask = async (path, options) => {
    const response = await worker.fetch(new Request(RELAY + path, options), env, { waitUntil: (work) => later.push(work) })
    await Promise.all(later)
    return response
  }
  await ask('/')
  const page = JSON.parse((await env.DB.prepare("SELECT value FROM settings WHERE name = 'page'").first()).value)
  const open = (message, origin = TRAIL) => ask('/opened', { method: 'POST', headers: { Origin: origin }, body: JSON.stringify({ id: crypto.randomUUID(), stop: 1, at: new Date().toISOString(), ...message }) })
  const list = async () => (await ask(`/${page}/list`)).json()
  return { ask, page, open, list, pushes, service }
}

const bytes = (string) => Buffer.from(string, 'base64url')

async function phone(endpoint = 'https://push.test/one') {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const own = Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey))
  const auth = Buffer.from(crypto.getRandomValues(new Uint8Array(16)))
  const hkdf = async (secret, salt, info, length) =>
    Buffer.from(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']), length * 8))
  return {
    subscription: JSON.stringify({ endpoint, keys: { p256dh: own.toString('base64url'), auth: auth.toString('base64url') } }),
    // Undoes RFC 8291 the way a phone does.
    async read(body) {
      const sealed = Buffer.from(body)
      const salt = sealed.subarray(0, 16)
      const theirs = sealed.subarray(21, 21 + sealed[20])
      const theirKey = await crypto.subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
      const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: theirKey }, pair.privateKey, 256)
      const secret = await hkdf(shared, auth, Buffer.concat([Buffer.from('WebPush: info\0'), own, theirs]), 32)
      const key = await crypto.subtle.importKey('raw', await hkdf(secret, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt'])
      const iv = await hkdf(secret, salt, Buffer.from('Content-Encoding: nonce\0'), 12)
      const plain = Buffer.from(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, sealed.subarray(21 + sealed[20])))
      assert.equal(plain.at(-1), 2)
      return JSON.parse(plain.subarray(0, -1))
    },
  }
}

test('a quote opening reaches a phone that follows along', async () => {
  const { ask, page, open, pushes } = await relay()
  const mine = await phone()
  assert.equal((await ask(`/${page}/phone`, { method: 'POST', body: mine.subscription })).status, 201)
  assert.equal((await mine.read(pushes[0].body)).title, 'Notifications are on')

  assert.equal((await open({ stop: 5 })).status, 204)
  const message = await mine.read(pushes[1].body)
  assert.equal(message.title, 'Wānaka quote opened')
  assert.match(message.body, /^\d{1,2}:\d\d [ap]m$/)
})

test('the message is signed with the key the phone was given', async () => {
  const { ask, page, pushes } = await relay()
  await ask(`/${page}/phone`, { method: 'POST', body: (await phone()).subscription })
  const [, head, claims, signature, key] = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(pushes[0].headers.Authorization)
  const { aud, exp, sub } = JSON.parse(bytes(claims))
  assert.equal(aud, 'https://push.test')
  assert.ok(exp * 1000 > Date.now() && exp * 1000 < Date.now() + 24 * 60 * 60 * 1000)
  assert.equal(sub, TRAIL)
  const verifier = await crypto.subtle.importKey('raw', bytes(key), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifier, bytes(signature), Buffer.from(`${head}.${claims}`)))
  assert.ok((await (await ask(`/${page}/`)).text()).includes(`applicationServerKey: '${key}'`))
})

test('it knows the same towns as the trail', async () => {
  const { open, list } = await relay()
  for (const i of stops.keys()) await open({ stop: i + 1, at: new Date(Date.now() - i * 60000).toISOString() })
  assert.deepEqual((await list()).map(({ town }) => town), stops.map(({ town }) => town))
})

test('sending the same one twice notifies once', async () => {
  const { ask, page, open, list, pushes } = await relay()
  await ask(`/${page}/phone`, { method: 'POST', body: (await phone()).subscription })
  const id = crypto.randomUUID()
  await open({ id })
  assert.equal((await open({ id })).status, 204)
  assert.equal(pushes.length, 2)
  assert.equal((await list()).length, 1)
})

test('one that waited for reception says the day it opened', async () => {
  const { open, list } = await relay()
  await open({ stop: 2, at: '2026-12-20T00:05:00Z' })
  assert.deepEqual(await list(), [{ town: 'Hanmer Springs', when: '20 Dec, 1:05 pm' }])
})

test('it turns away nonsense, other websites and floods', async () => {
  const { ask, open, list } = await relay()
  for (const wrong of [{ stop: 9 }, { stop: 0 }, { stop: '1' }, { stop: 1.5 }, { id: 'x' }, { id: '<b>hello</b>' }, { at: 'noon' }, { at: null }]) assert.equal((await open(wrong)).status, 400, JSON.stringify(wrong))
  assert.equal((await open({}, 'https://elsewhere.test')).status, 403)
  assert.equal((await ask('/opened')).status, 405)
  assert.equal((await list()).length, 0)
  for (let i = 0; i < 20; i++) assert.equal((await open({})).status, 204)
  assert.equal((await open({})).status, 429)
})

test('nothing private shows without the address', async () => {
  const { ask, page } = await relay()
  assert.ok(page.length >= 24)
  for (const path of ['/', '/list', '/phone', '/settings', `/${page.slice(0, -1)}/`, `/${page}x/list`]) assert.equal((await ask(path)).status, 404, path)
  assert.equal((await ask(`/${page}`)).headers.get('Location'), `${RELAY}/${page}/`)
  assert.equal((await ask(`/${page}/`)).status, 200)
})

test('a phone that has gone is forgotten, and one the push service refuses is not kept', async () => {
  const { ask, page, open, pushes, service } = await relay()
  await ask(`/${page}/phone`, { method: 'POST', body: (await phone()).subscription })
  service.status = 410
  await open({})
  await open({})
  assert.equal(pushes.length, 2)
  assert.equal((await ask(`/${page}/phone`, { method: 'POST', body: (await phone('https://push.test/two')).subscription })).status, 502)
})
