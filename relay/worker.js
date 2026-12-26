// The relay, a Cloudflare Worker. The trail tells it when a quote opens, and it emails
// the person following along.
//
// It needs three things set on the Worker in Cloudflare: a D1 database bound as DB, an email
// binding called EMAIL, and a variable called FOLLOWER with the address to write to.

const TRAIL = 'https://pietrail.dowse.nz'
const FROM = { email: 'quotes@pie-alerts.dowse.nz', name: 'Pie Trail' }
const TOWNS = ['Havelock', 'Hanmer Springs', 'Methven', 'Lake Tekapo', 'Wānaka', 'Arrowtown', 'Te Anau', 'Invercargill']
const DAY = 24 * 60 * 60 * 1000
const MOST_IN_A_DAY = 20 // anybody can find the address, so don't let them fill an inbox

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/opened') return new Response('Not found', { status: 404 })
    const status = await opened(request, env)
    return new Response(null, { status, headers: { 'Access-Control-Allow-Origin': env.TRAIL ?? TRAIL } })
  },
}

// Answers 204 only once the email has gone. After anything else but a 400 the phone keeps it
// and sends it again.
async function opened(request, { DB, EMAIL, FOLLOWER, TRAIL: trail = TRAIL }) {
  if (request.method !== 'POST') return 405
  if (request.headers.get('Origin') !== trail) return 403

  const { id, stop, at } = await request.json().catch(() => ({}))
  const town = Number.isInteger(stop) && TOWNS[stop - 1]
  if (!town || !/^[\w-]{8,64}$/.test(id) || !Date.parse(at)) return 400

  await DB.prepare('CREATE TABLE IF NOT EXISTS opened (id TEXT PRIMARY KEY, stop INTEGER NOT NULL, opened_at INTEGER NOT NULL, heard_at INTEGER NOT NULL)').run()
  // A phone that never got its answer sends again, so the same one can come twice.
  if (await DB.prepare('SELECT 1 FROM opened WHERE id = ?').bind(id).first()) return 204

  const now = Date.now()
  const { today } = await DB.prepare('SELECT count(*) AS today FROM opened WHERE heard_at > ?').bind(now - DAY).first()
  if (today >= MOST_IN_A_DAY) return 429

  const openedAt = Math.min(Date.parse(at), now)
  try {
    await EMAIL.send({
      to: FOLLOWER,
      from: FROM,
      subject: `${town} quote opened`,
      text: `The ${town} quote on the pie trail was opened at ${sayWhen(openedAt)}.\n\nThis email is automatic. The trail is at ${TRAIL}.\n`,
    })
  } catch (error) {
    console.error('Email not sent', error.code, error.message)
    return 502
  }
  await DB.prepare('INSERT OR IGNORE INTO opened (id, stop, opened_at, heard_at) VALUES (?, ?, ?, ?)').bind(id, stop, openedAt, now).run()
  return 204
}

function sayWhen(time) {
  const nz = (options) => new Intl.DateTimeFormat('en-NZ', { timeZone: 'Pacific/Auckland', ...options }).format(time)
  return `${nz({ hour: 'numeric', minute: '2-digit', hour12: true })} on ${nz({ weekday: 'long', day: 'numeric', month: 'long' })}`
}
