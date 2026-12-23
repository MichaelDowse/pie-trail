// The rules of the trail: how far away a stop is, whether you've arrived, and
// which stop is next. No page or phone code in here.

// In metres: how close counts as arrived, how much of the phone's own error to forgive
// on top, and how vague a fix can be before it can't open a quote. A stop can set its own `within`.
const pieRules = { within: 200, slack: 100, rough: 500 }

export function metresBetween(a, b) {
  const rad = (degrees) => (degrees * Math.PI) / 180
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(h))
}

// 'here', 'away', or 'rough' when the phone could be at the shop but won't say.
export function arrival(position, stop, { within, slack, rough } = pieRules) {
  const metres = metresBetween(position, stop)
  const accuracy = position.accuracy ?? 0
  const reach = stop.within ?? within
  if (accuracy > rough) {
    return { state: metres <= accuracy + reach ? 'rough' : 'away', metres }
  }
  return { state: metres <= reach + Math.min(accuracy, slack) ? 'here' : 'away', metres }
}

export function sayDistance(metres) {
  if (metres < 995) return `${Math.max(10, Math.round(metres / 10) * 10)} m`
  const km = metres / 1000
  return `${km < 9.95 ? km.toFixed(1) : Math.round(km).toLocaleString('en-NZ')} km`
}

export function lastUnlocked(unlocked) {
  return Math.max(0, ...Object.keys(unlocked).map(Number))
}

// The one after the furthest you've been, so skipping a town never leaves you stuck behind it.
export function nextStop(unlocked, howMany) {
  return Math.min(lastUnlocked(unlocked) + 1, howMany)
}
