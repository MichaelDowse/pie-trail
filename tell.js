// Tells the relay when a quote opens: which stop and when, and nothing else. Most of the
// trail has no reception, so each one waits on the phone until it gets through.
const KEY = 'pie-trail-to-send'

let relay = null
let sending = false
let retry = null

function waiting() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? []
  } catch {
    return []
  }
}

function keep(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // Storage is off, so there's nowhere to keep it.
  }
}

export function startTelling(address) {
  relay = address
  addEventListener('online', send)
  document.addEventListener('visibilitychange', () => document.hidden || send())
  send()
}

export function tell(stop, at) {
  if (!relay) return
  keep([...waiting(), { id: crypto.randomUUID(), stop, at }])
  send()
}

async function send() {
  if (sending) return
  sending = true
  clearTimeout(retry)
  let next
  while ((next = waiting()[0])) {
    // As plain text, so the browser doesn't have to ask the relay's permission first.
    const response = await fetch(`${relay}/opened`, { method: 'POST', body: JSON.stringify(next), keepalive: true, signal: AbortSignal.timeout(20000) }).catch(() => null)
    // 400 means it will never be accepted, so don't let it hold up the rest.
    if (!response?.ok && response?.status !== 400) {
      retry = setTimeout(send, 60000)
      break
    }
    keep(waiting().filter(({ id }) => id !== next.id))
  }
  sending = false
}
