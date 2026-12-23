import { stops } from './stops.js'
import { arrival, isUncovered, lastUnlocked, sayDistance } from './trail.js'
import { savingSteps } from './saving.js'

const SAVED_AS = 'pie-trail'
const $ = (selector, within = document) => within.querySelector(selector)
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

// On your own computer stop 1 moves to wherever you are, so you can unlock it from
// your chair. None of this happens on the live site.
//   ?app       opens the trail without saving it to a home screen; so do the rest
//   ?real      leaves stop 1 in Havelock
//   ?at=3      stands you at stop 3, and ?at=-43.5,172.6 anywhere else
//   ?offline   saves the page for use with no reception
const testing = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search)
const onHomeScreen = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches

let unlocked = load()
let position = null
let problem = null
let watching = null
let shopOneMoved = false

function load() {
  try {
    return JSON.parse(localStorage.getItem(SAVED_AS))?.unlocked ?? {}
  } catch {
    return {}
  }
}

function save() {
  try {
    localStorage.setItem(SAVED_AS, JSON.stringify({ unlocked }))
  } catch {
    // Private browsing with storage off: the trail still works until the page closes.
  }
}

/* Drawing the trail */

const halfPie = (number) => `
  <svg class="pie" viewBox="0 0 230 230" aria-hidden="true">
    <circle cx="115" cy="115" r="106" fill="#E0A044" stroke="#3B2314" stroke-width="6"/>
    <circle cx="115" cy="115" r="92" fill="none" stroke="#3B2314" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 13"/>
    <circle cx="115" cy="115" r="76" fill="#F2C46D" stroke="#3B2314" stroke-width="5"/>
    <text x="115" y="147" text-anchor="middle">${number}</text>
  </svg>`

const door = (number) => `
  <button class="door" type="button" aria-label="Stop ${number}, covered. Opens after stop ${number - 1}.">
    <span class="flap left">${halfPie(number)}</span>
    <span class="flap right">${halfPie(number)}</span>
    <span class="hint" aria-hidden="true">Opens after stop ${number - 1}</span>
  </button>`

const mapLink = (stop) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${stop.shop}, ${stop.address}, ${stop.town}, New Zealand`)}`

const card = (stop, number) => `
  <article class="card">
    <img class="art" src="art/stop-${number}.svg" alt="" width="112" height="112">
    <p class="town">${stop.town}</p>
    <h2>${stop.shop}</h2>
    <p class="order"><b>Try</b> ${stop.order}</p>
    <p class="note">${stop.note}</p>
    <p class="hours">${stop.hours}</p>
    <p class="address"><a href="${mapLink(stop)}" target="_blank" rel="noopener">${stop.address}</a></p>
    <div class="panel"></div>
    ${stop.detour ? `<p class="detour"><b>Worth a hitch off the trail</b>${stop.detour.shop}<span>${stop.detour.order}</span></p>` : ''}
  </article>`

function draw() {
  $('.stops').innerHTML = stops
    .map((stop, i) => {
      const number = i + 1
      const open = isUncovered(number, unlocked)
      return `<li class="stop ${open ? 'open' : 'covered'}" id="stop-${number}" data-stop="${number}" tabindex="-1">
        <span class="medal" aria-hidden="true">${number}</span>
        <div class="place">${open ? card(stop, number) : door(number)}</div>
      </li>`
    })
    .join('')
  $('.steps').innerHTML = stops
    .map((_, i) => `<button type="button" data-do="go" data-stop="${i + 1}"><i>${i + 1}</i></button>`)
    .join('')
  refresh()
}

// Slips the card in behind the door, then opens the door once you've swiped to it.
function uncover(number) {
  const item = $(`#stop-${number}`)
  if (!item?.classList.contains('covered')) return
  const place = $('.place', item)
  const shut = $('.door', place)
  item.classList.replace('covered', 'open')
  shut.disabled = true
  shut.classList.remove('nope')
  shut.setAttribute('aria-hidden', 'true')
  place.insertAdjacentHTML('afterbegin', card(stops[number - 1], number))

  if (reducedMotion.matches || !('IntersectionObserver' in window)) return shut.remove()
  const seen = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return
      seen.disconnect()
      shut.classList.add('opening')
      setTimeout(() => shut.remove(), 1500)
    },
    { threshold: 0.8 }
  )
  seen.observe(place)
}

/* Moving along the trail */

const nextStop = () => Math.min(lastUnlocked(unlocked) + 1, stops.length)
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
  $('.steps').childNodes.forEach((step, i) => {
    const number = i + 1
    const state = unlocked[number] ? 'unlocked' : isUncovered(number, unlocked) ? stops[i].town : 'covered'
    step.className = unlocked[number] ? 'done' : isUncovered(number, unlocked) ? 'next' : ''
    step.setAttribute('aria-label', `Stop ${number}, ${state}`)
    step.toggleAttribute('aria-current', number === current)
  })
}

/* What each uncovered stop says about you */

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
        <p>${quote.by}</p>
        <svg class="stamp" viewBox="0 0 120 120" role="img" aria-label="Stamped ${date} ${day.getFullYear()}">
          <defs><path id="ring-${number}" d="M60 60 m-42 0 a42 42 0 1 1 84 0 a42 42 0 1 1 -84 0"/></defs>
          <circle cx="60" cy="60" r="56"/><circle cx="60" cy="60" r="34"/>
          <text class="ring"><textPath href="#ring-${number}" startOffset="25%" text-anchor="middle">${stop.town.toUpperCase()}</textPath></text>
          <text x="60" y="60" text-anchor="middle">${date}</text>
          <text x="60" y="75" text-anchor="middle">${day.getFullYear()}</text>
        </svg>
      </div>
    </div>
    ${number === lastUnlocked(unlocked) ? onward(number) : ''}`
}

const onward = (number) =>
  number < stops.length
    ? `<button class="go" type="button" data-do="go" data-stop="${number + 1}">On to stop ${number + 1}</button>`
    : '<p class="sign-off">Walk far. Eat pies.</p>'

const fine = (text) => `<p class="fine">${text}</p>`
const checkAgain = '<button class="go" type="button" data-do="check">Check again</button>'

const problems = {
  blocked: 'Location is blocked. Allow it for Pie Trail in your phone’s settings, then check again.',
  lost: 'Your phone couldn’t work out where it is. Step outside, where the signal is better, and check again.',
  missing: 'This device can’t share its location.',
}

function panelFor(number) {
  const stop = stops[number - 1]
  if (unlocked[number]) return ['unlocked', quotePanel(stop, number)]
  if (problem) return [problem, `<p class="problem">${problems[problem]}</p>${problem === 'missing' ? '' : checkAgain}`]
  if (!position) return ['looking', `<p class="looking">Finding you…</p>${fine('Allow location when your phone asks. It isn’t saved or sent anywhere.')}`]

  const { state, metres } = arrival(position, stop)
  if (state === 'here') {
    return ['here', `<p class="here">You’re here.</p><button class="go" type="button" data-do="unlock" data-stop="${number}">Unlock stop ${number}</button>`]
  }
  if (state === 'rough') {
    return ['rough', `<p class="problem">Your phone is only giving a rough location, so this could be the place. Turn on Precise Location for Pie Trail in your phone’s settings, then check again.</p>${checkAgain}`]
  }
  return ['away', `<p class="away"><strong>${sayDistance(metres)}</strong> to go</p>${fine('In a straight line. Changes as you walk.')}`]
}

function refresh() {
  const reached = lastUnlocked(unlocked)

  stops.forEach((stop, i) => {
    const panel = $(`#stop-${i + 1} .panel`)
    if (!panel) return
    const [state, html] = panelFor(i + 1)
    if (panel.innerHTML !== html && panel.dataset.html !== html) {
      const arriving = state === 'here' && panel.dataset.state !== 'here'
      panel.innerHTML = html
      panel.dataset.html = html
      panel.dataset.state = state
      if (arriving) announce(`You’re at ${stop.shop}. You can unlock stop ${i + 1}.`)
      else if (problem) announce(problems[problem])
    }
  })

  // Somebody who skipped a town still gets in when they reach a later shop.
  const later = position ? stops.findIndex((stop, i) => !isUncovered(i + 1, unlocked) && arrival(position, stop).state === 'here') + 1 : 0
  $('.later')?.remove()
  if (later) {
    $(`#stop-${reached + 1} .panel`).insertAdjacentHTML(
      'beforebegin',
      `<div class="later"><p>You’ve walked ahead to stop ${later}.</p><button class="go" type="button" data-do="unlock" data-stop="${later}">Unlock stop ${later}</button></div>`
    )
  }

  document.querySelectorAll('.pin').forEach((pin) => pin.toggleAttribute('hidden', !isUncovered(Number(pin.dataset.stop), unlocked)))
  const showing = stops.filter((_, i) => isUncovered(i + 1, unlocked)).map((stop) => stop.town)
  $('.map-text').textContent = `Stops showing on the map: ${showing.join(', ')}.`

  $('.reset').hidden = !reached
  markSteps()
}

function announce(text) {
  $('.announcer').textContent = text
}

function unlock(number) {
  if (!position || arrival(position, stops[number - 1]).state !== 'here') return refresh()
  unlocked[number] = new Date().toISOString()
  save()
  for (let n = 1; n <= stops.length; n++) if (isUncovered(n, unlocked)) uncover(n)
  refresh()
  $(`#stop-${number}`).focus({ preventScroll: true })
  $(`#stop-${number} .quote`).scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' })
  const next = stops[number]
  announce(`Stop ${number} unlocked. ${next ? `Stop ${number + 1} is ${next.shop}, ${next.town}.` : 'That’s all eight.'}`)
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
  unlock: (button) => unlock(Number(button.dataset.stop)),
  map: () => $('.map').showModal(),
  'close-map': () => $('.map').close(),
  reset: () => {
    if (!confirm('Cover every stop after the first and lose your stamps?')) return
    unlocked = {}
    save()
    $('.map').close()
    draw()
    go(1, 'instant')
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
  if (!button) return
  actions[button.dataset.do]?.(button)
  if (button.matches('.door')) {
    button.classList.remove('nope')
    void button.offsetWidth // restarts the wobble
    button.classList.add('nope')
    announce(button.getAttribute('aria-label'))
  }
}

/* Opening it */

function openTrail() {
  $('.app').hidden = false
  draw()
  go(nextStop(), 'instant')
  markCurrent()
  $('.stops').addEventListener('scroll', markCurrent, { passive: true })
  addEventListener('resize', () => go(current, 'instant'))
  addEventListener('keydown', ({ key }) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[key]
    if (step && !$('.map').open) go(Math.min(Math.max(current + step, 1), stops.length))
  })
  document.addEventListener('click', onTap)

  // The GPS is hard on a battery, so it rests while the app is out of sight. Coming
  // back asks again, which also picks up a change made in the phone's settings.
  document.addEventListener('visibilitychange', () => (document.hidden ? stopWatching() : watch()))
  watch()
}

if (onHomeScreen || (testing && location.search)) openTrail()
else savingSteps($('.saving'), Boolean(testing))

// Keeps the page working where there's no reception, which is most of the trail.
if ('serviceWorker' in navigator && (!testing || onHomeScreen || testing.has('offline'))) navigator.serviceWorker.register('sw.js')
