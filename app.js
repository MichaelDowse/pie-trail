import { arrival, nextStop, sayDistance } from './trail.js'
import { savingSteps } from './saving.js'
import { startTelling, tell } from './tell.js'

// The page says which trail it's for. Without a word from it, that's the pies.
const { stops, savedAs, signOff, rules, relay } = await import(document.documentElement.dataset.trail ?? './stops.js')

const appName = document.querySelector('meta[name="apple-mobile-web-app-title"]').content
const file = (path) => new URL(path, import.meta.url).href
const $ = (selector, within = document) => within.querySelector(selector)
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

// On your own computer stop 1 moves to wherever you are, so its quote opens without
// leaving your chair. None of this happens on the live site.
//   ?app       opens the trail without saving it to a home screen; so do the rest
//   ?real      leaves stop 1 in Havelock
//   ?at=3      stands you at stop 3, and ?at=-43.5,172.6 anywhere else
//   ?offline   saves the page for use with no reception
//   ?relay=…   sends opened quotes to a relay at that address, and otherwise none are sent
const testing = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search)
const onHomeScreen = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches

let unlocked = load()
let position = null
let problem = null
let watching = null
let shopOneMoved = false

function load() {
  try {
    return JSON.parse(localStorage.getItem(savedAs))?.unlocked ?? {}
  } catch {
    return {}
  }
}

function save() {
  try {
    localStorage.setItem(savedAs, JSON.stringify({ unlocked }))
  } catch {
    // Private browsing with storage off: the trail still works until the page closes.
  }
}

/* Drawing the trail */

const pie = `<img class="pie" src="${file('art/pie.svg')}" alt="">`
const flaps = `<span class="flap left" aria-hidden="true">${pie}</span><span class="flap right" aria-hidden="true">${pie}</span>`

const mapLink = (stop) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.mapQuery ?? `${stop.shop}, ${stop.address}, ${stop.town}, New Zealand`)}`

const card = (stop, number) => `
  <article class="card">
    <img class="art" src="${file(`art/stop-${number}.svg`)}" alt="" width="112" height="112">
    <p class="town">${stop.town}</p>
    <h2>${stop.shop}</h2>
    ${stop.order ? `<p class="order"><b>Try</b> ${stop.order}</p>` : ''}
    <p class="note">${stop.note}</p>
    ${stop.hours ? `<p class="hours">${stop.hours}</p>` : ''}
    <p class="address"><a href="${mapLink(stop)}" target="_blank" rel="noopener">${stop.address}</a></p>
    <div class="panel"></div>
    <p class="cover">${flaps}<span class="label">Quote opens when you arrive</span></p>
    ${stop.detour ? `<p class="detour"><b>Worth a hitch off the trail</b>${stop.detour.shop}<span>${stop.detour.order}</span></p>` : ''}
  </article>`

function draw() {
  $('.stops').innerHTML = stops
    .map(
      (stop, i) => `<li class="stop" id="stop-${i + 1}" data-stop="${i + 1}" tabindex="-1">
        <span class="medal" aria-hidden="true">${i + 1}</span>
        ${card(stop, i + 1)}
      </li>`
    )
    .join('')
  $('.steps').innerHTML = stops
    .map((_, i) => `<button type="button" data-do="go" data-stop="${i + 1}"><i>${i + 1}</i></button>`)
    .join('')
  refresh()
}

/* Moving along the trail */

let current = 0

function go(number, behavior = reducedMotion.matches ? 'instant' : 'smooth') {
  const list = $('.stops')
  const item = $(`#stop-${number}`)
  if (item) list.scrollTo({ left: item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2, behavior })
}

function markCurrent() {
  const list = $('.stops')
  const middle = list.scrollLeft + list.clientWidth / 2
  const gap = (item) => Math.abs(item.offsetLeft + item.offsetWidth / 2 - middle)
  const nearest = [...list.children].reduce((best, item) => (gap(item) < gap(best) ? item : best))
  current = Number(nearest.dataset.stop)
  markSteps()
}

function markSteps() {
  const next = nextStop(unlocked, stops.length)
  $('.steps').childNodes.forEach((step, i) => {
    const number = i + 1
    step.className = unlocked[number] ? 'done' : number === next ? 'next' : ''
    step.setAttribute('aria-label', `Stop ${number}, ${stops[i].town}${unlocked[number] ? ', visited' : ''}`)
    if (number === current) step.setAttribute('aria-current', 'step')
    else step.removeAttribute('aria-current')
  })
}

/* What each stop says about you */

const quotePanel = (stop, number) => {
  const { quote } = stop
  const day = new Date(unlocked[number])
  const date = day.toLocaleDateString('en-NZ', { day: 'numeric', month: 'short' })
  return `
    <div class="quote">
      <blockquote>
        <p${quote.lang ? ` lang="${quote.lang}"` : ''}>${quote.text}</p>
        ${quote.meaning ? `<p class="meaning">${quote.meaning}</p>` : ''}
      </blockquote>
      <div class="signed">
        <p>${quote.by ?? ''}</p>
        <svg class="stamp" viewBox="0 0 120 120" role="img" aria-label="Stamped ${date} ${day.getFullYear()}">
          <defs><path id="ring-${number}" d="M60 60 m-42 0 a42 42 0 1 1 84 0 a42 42 0 1 1 -84 0"/></defs>
          <circle cx="60" cy="60" r="56"/><circle cx="60" cy="60" r="34"/>
          <text class="ring"><textPath href="#ring-${number}" startOffset="25%" text-anchor="middle">${stop.town.toUpperCase()}</textPath></text>
          <text x="60" y="60" text-anchor="middle">${date}</text>
          <text x="60" y="75" text-anchor="middle">${day.getFullYear()}</text>
        </svg>
      </div>
    </div>
    ${number === stops.length ? `<p class="sign-off">${signOff}</p>` : ''}`
}

const fine = (text) => `<p class="fine">${text}</p>`
const checkAgain = '<button class="go" type="button" data-do="check">Check again</button>'

const problems = {
  blocked: `Location is blocked. Allow it for ${appName} in your phone’s settings, then check again.`,
  lost: 'Your phone couldn’t work out where it is. Step outside, where the signal is better, and check again.',
  missing: 'This device can’t share its location.',
}

function panelFor(number) {
  const stop = stops[number - 1]
  if (unlocked[number]) return quotePanel(stop, number)
  if (problem) return `<p class="problem">${problems[problem]}</p>${problem === 'missing' ? '' : checkAgain}`
  if (!position) return `<p class="looking">Finding you…</p>${fine(`Allow location when your phone asks. ${relay ? 'It stays on your phone.' : 'It isn’t saved or sent anywhere.'}`)}`

  const { state, metres } = arrival(position, stop, rules)
  if (state === 'rough') {
    return `<p class="problem">Your phone is only giving a rough location, so this could be the place. Turn on Precise Location for ${appName} in your phone’s settings, then check again.</p>${checkAgain}`
  }
  return `<p class="away"><strong>${sayDistance(metres)}</strong> away</p>${fine('In a straight line. Changes as you walk.')}`
}

function refresh() {
  const arrived = position ? stops.findIndex((stop, i) => !unlocked[i + 1] && arrival(position, stop, rules).state === 'here') + 1 : 0
  if (arrived) {
    unlocked[arrived] = new Date().toISOString()
    save()
    tell(arrived, unlocked[arrived])
  }

  stops.forEach((_, i) => {
    const panel = $(`#stop-${i + 1} .panel`)
    const html = panelFor(i + 1)
    if (panel.dataset.html === html) return
    panel.innerHTML = html
    panel.dataset.html = html
  })

  if (arrived) reveal(arrived)
  else if (problem) announce(problems[problem])
  $('.reset').hidden = !Object.keys(unlocked).length
  markSteps()
}

// Brings the stop over with its quote still covered, then opens it once it's in view. The
// pocket money waits until there's been time to read the quote. The hospital page has none.
function reveal(number) {
  const stop = stops[number - 1]
  const quote = $(`#stop-${number} .quote`)
  announce(`You’re at ${stop.shop}. ${stop.quote.text} ${stop.quote.by ?? ''}`)
  go(number)
  const payUp = (wait) => setTimeout(() => $('.money')?.showModal(), wait)
  if (reducedMotion.matches) return payUp(2500)

  quote.classList.add('shut')
  quote.insertAdjacentHTML('beforeend', flaps)
  const seen = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return
      seen.disconnect()
      setTimeout(() => quote.classList.replace('shut', 'opening'), 700)
      setTimeout(() => {
        quote.classList.remove('opening')
        quote.querySelectorAll('.flap').forEach((flap) => flap.remove())
      }, 2600)
      payUp(4500)
    },
    { threshold: 0.8 }
  )
  seen.observe($(`#stop-${number} .card`))
}

function announce(text) {
  $('.announcer').textContent = text
}

/* Finding you */

function watch() {
  const pretend = pretendPosition()
  if (pretend) {
    position = pretend
    return refresh()
  }
  if (!('geolocation' in navigator)) {
    problem = 'missing'
    return refresh()
  }
  stopWatching()
  problem = null
  watching = navigator.geolocation.watchPosition(
    ({ coords }) => {
      position = { lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy }
      if (testing && !testing.has('real')) {
        position.accuracy = 0 // a computer's fix can be vague, so take it as exact
        if (!shopOneMoved) Object.assign(stops[0], { lat: position.lat, lon: position.lon })
        shopOneMoved = true
      }
      problem = null
      refresh()
    },
    (error) => {
      if (error.code === error.PERMISSION_DENIED) {
        position = null
        problem = 'blocked'
        stopWatching()
      } else if (!position) {
        problem = 'lost'
        stopWatching()
      }
      refresh()
    },
    { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 }
  )
  refresh()
}

function stopWatching() {
  if (watching !== null) navigator.geolocation.clearWatch(watching)
  watching = null
}

function pretendPosition() {
  if (!testing || !testing.get('at')) return null
  const [lat, lon] = testing.get('at').split(',').map(Number)
  const stop = stops[lat - 1]
  return lon === undefined ? stop && { lat: stop.lat, lon: stop.lon, accuracy: 10 } : { lat, lon, accuracy: 10 }
}

/* Listening */

const actions = {
  check: watch,
  go: (button) => go(Number(button.dataset.stop)),
  map: () => $('.map').showModal(),
  'close-map': () => $('.map').close(),
  'close-money': () => $('.money').close(),
  reset: () => {
    if (!confirm('Cover every quote again and lose your stamps?')) return
    unlocked = {}
    save()
    $('.map').close()
    go(1, 'instant')
    draw()
  },
}

function onTap(event) {
  // Tapping the edge of a neighbouring stop brings it over, whatever's on it.
  const item = event.target.closest('.stop')
  if (item && Number(item.dataset.stop) !== current) {
    event.preventDefault()
    return go(Number(item.dataset.stop))
  }
  const button = event.target.closest('button')
  actions[button?.dataset.do]?.(button)
}

/* Opening it */

function openTrail() {
  $('.app').hidden = false
  draw()
  go(nextStop(unlocked, stops.length), 'instant')
  markCurrent()
  $('.stops').addEventListener('scroll', markCurrent, { passive: true })
  addEventListener('resize', () => go(current, 'instant'))
  addEventListener('keydown', ({ key }) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[key]
    if (step && !$('dialog[open]')) go(Math.min(Math.max(current + step, 1), stops.length))
  })
  document.addEventListener('click', onTap)

  // The GPS is hard on a battery, so it rests while the app is out of sight. Coming
  // back asks again, which also picks up a change made in the phone's settings.
  document.addEventListener('visibilitychange', () => (document.hidden ? stopWatching() : watch()))

  const tellTo = testing ? testing.get('relay') : relay
  if (tellTo) startTelling(tellTo)
  watch()
}

// Safari can get here before the styles have, and the carousel can't be measured without them.
const styles = $('link[rel="stylesheet"]')
if (!styles.sheet) await new Promise((ready) => ['load', 'error'].forEach((event) => styles.addEventListener(event, ready, { once: true })))

if (onHomeScreen || (testing && location.search)) openTrail()
else savingSteps($('.saving'), Boolean(testing))

// Keeps the page working where there's no reception, which is most of the trail.
if ('serviceWorker' in navigator && (!testing || onHomeScreen || testing.has('offline'))) navigator.serviceWorker.register(file('sw.js'))
