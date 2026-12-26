import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { stops } from '../stops.js'
import worker from './worker.js'

const TRAIL = 'https://pietrail.dowse.nz'
const FOLLOWER = 'someone@example.com'

// The parts of Cloudflare's D1 that the relay uses.
function database() {
  const db = new DatabaseSync(':memory:')
  const prepare = (sql, values = []) => ({
    bind: (...more) => prepare(sql, more),
    first: async () => db.prepare(sql).get(...values) ?? null,
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...values).changes) } }),
  })
  return { prepare }
}

function relay() {
  const emails = []
  const post = { working: true }
  const EMAIL = {
    async send(email) {
      if (!post.working) throw Object.assign(new Error('Not today'), { code: 'E_TEST' })
      emails.push(email)
    },
  }
  const env = { DB: database(), EMAIL, FOLLOWER }
  const ask = (path, options) => worker.fetch(new Request(`https://relay.test${path}`, options), env)
  const open = (message, origin = TRAIL) => ask('/opened', { method: 'POST', headers: { Origin: origin }, body: JSON.stringify({ id: crypto.randomUUID(), stop: 1, at: new Date().toISOString(), ...message }) })
  return { ask, open, emails, post }
}

test('a quote opening sends an email with the stop and the time', async () => {
  const { open, emails } = relay()
  const response = await open({ stop: 2, at: '2026-12-20T00:05:00Z' })
  assert.equal(response.status, 204)
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), TRAIL)
  assert.equal(emails.length, 1)
  assert.equal(emails[0].to, FOLLOWER)
  assert.equal(emails[0].subject, 'Hanmer Springs quote opened')
  assert.match(emails[0].text, /^The Hanmer Springs quote on the pie trail was opened at 1:05\spm on Sunday,? 20 December\.\n/)
})

test('it knows the same towns as the trail', async () => {
  const { open, emails } = relay()
  for (const i of stops.keys()) await open({ stop: i + 1 })
  assert.deepEqual(emails.map(({ subject }) => subject), stops.map(({ town }) => `${town} quote opened`))
})

test('sending the same one twice emails once', async () => {
  const { open, emails } = relay()
  const id = crypto.randomUUID()
  await open({ id })
  assert.equal((await open({ id })).status, 204)
  assert.equal(emails.length, 1)
})

test('when the email fails the phone is told to try again, and the next try goes', async (t) => {
  t.mock.method(console, 'error', () => {})
  const { open, emails, post } = relay()
  const id = crypto.randomUUID()
  post.working = false
  assert.equal((await open({ id })).status, 502)
  post.working = true
  assert.equal((await open({ id })).status, 204)
  assert.equal(emails.length, 1)
})

test('it turns away nonsense, other websites and floods', async () => {
  const { ask, open, emails } = relay()
  for (const wrong of [{ stop: 9 }, { stop: 0 }, { stop: '1' }, { stop: 1.5 }, { id: 'x' }, { id: '<b>hello</b>' }, { at: 'noon' }, { at: null }]) assert.equal((await open(wrong)).status, 400, JSON.stringify(wrong))
  assert.equal((await open({}, 'https://elsewhere.test')).status, 403)
  assert.equal((await ask('/opened')).status, 405)
  assert.equal((await ask('/')).status, 404)
  assert.equal(emails.length, 0)
  for (let i = 0; i < 20; i++) assert.equal((await open({})).status, 204)
  assert.equal((await open({})).status, 429)
  assert.equal(emails.length, 20)
})
