// The rules of the trail: how far away a stop is, whether you've arrived, and
// which stops are still covered. No page or phone code in here.

const ARRIVED_WITHIN = 200 // metres from the shop
const GPS_SLACK = 100 // most of the phone's own error we'll forgive, in metres
const ROUGH_FIX = 500 // a fix less certain than this can't unlock anything

export function metresBetween(a, b) {
  const rad = (degrees) => (degrees * Math.PI) / 180
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(h))
}

// 'here', 'away', or 'rough' when the phone could be at the shop but won't say.
export function arrival(position, stop) {
  const metres = metresBetween(position, stop)
  const accuracy = position.accuracy ?? 0
  if (accuracy > ROUGH_FIX) {
    return { state: metres <= accuracy + ARRIVED_WITHIN ? 'rough' : 'away', metres }
  }
  return { state: metres <= ARRIVED_WITHIN + Math.min(accuracy, GPS_SLACK) ? 'here' : 'away', metres }
}

export function sayDistance(metres) {
  if (metres < 995) return `${Math.max(10, Math.round(metres / 10) * 10)} m`
  const km = metres / 1000
  return `${km < 9.95 ? km.toFixed(1) : Math.round(km).toLocaleString('en-NZ')} km`
}

export function lastUnlocked(unlocked) {
  return Math.max(0, ...Object.keys(unlocked).map(Number))
}

// Unlocking a stop uncovers the next one. Reaching a later shop uncovers the
// ones before it, so skipping a town never leaves anybody stuck.
export function isUncovered(number, unlocked) {
  return number <= lastUnlocked(unlocked) + 1
}
