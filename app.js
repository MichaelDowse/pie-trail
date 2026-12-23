import { stops } from './stops.js'
import { arrival, isUncovered, lastUnlocked, sayDistance } from './trail.js'

const SAVED_AS = 'pie-trail'
const $ = (selector, within = document) => within.querySelector(selector)
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

// On your own computer stop 1 moves to wherever you are, so you can unlock it from
// your chair. None of this happens on the live site.
//   ?real      leaves stop 1 in Havelock
//   ?at=3      stands you at stop 3, and ?at=-43.5,172.6 anywhere else
//   ?offline   saves the page for use with no reception
const testing = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search)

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

const path = (d) =>
  `<svg class="path" viewBox="0 0 160 100" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`

function trailSegment(number) {
  const from = number % 2 ? 20 : 140
  const to = 160 - from
  const top = number === 1 ? 'M80 0 V100' : `M${from} 0 C${from} 34 ${from + (80 - from) / 3} 69 80 100`
  const bottom = number === stops.length ? 'M80 0 V100' : `M80 0 C${to + (80 - to) / 3} 31 ${to} 66 ${to} 100`
  return `<div class="paths">${path(top)}${path(bottom)}</div>`
}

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
      return `<li class="stop ${open ? 'open' : 'covered'}" id="stop-${number}" tabindex="-1">
        ${trailSegment(number)}
        <span class="medal" aria-hidden="true">${open ? number : ''}</span>
        <div class="place">${open ? card(stop, number) : door(number)}</div>
      </li>`
    })
    .join('')
  refresh()
}

// Slips the card in behind the door, then opens the door once it's on screen.
function uncover(number) {
  const item = $(`#stop-${number}`)
  if (!item?.classList.contains('covered')) return
  const place = $('.place', item)
  const shut = $('.door', place)
  item.classList.replace('covered', 'open')
  $('.medal', item).textContent = number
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
    { rootMargin: '-25% 0px' }
  )
  seen.observe(place)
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
    ${number < stops.length ? `<a class="next" href="#stop-${number + 1}">See stop ${number + 1}</a>` : ''}`
}

const fine = (text) => `<p class="fine">${text}</p>`
const check = (label) => `<button class="go" type="button" data-do="check">${label}</button>`

const problems = {
  blocked: 'Location is blocked for this page. Allow it in your browser’s settings, then check again.',
  lost: 'Your phone couldn’t work out where it is. Step outside, where the signal is better, and check again.',
  missing: 'This browser can’t share your location. Open the page on your phone.',
}

function panelFor(number) {
  const stop = stops[number - 1]
  if (unlocked[number]) return ['unlocked', quotePanel(stop, number)]
  if (problem) return [problem, `<p class="problem">${problems[problem]}</p>${problem === 'missing' ? '' : check('Check again')}`]
  if (!position) {
    if (watching !== null) return ['looking', '<p class="looking">Finding you…</p>']
    return ['asking', check('How far away am I?') + fine('Uses your phone’s location. This page doesn’t save it or send it anywhere.')]
  }

  const { state, metres } = arrival(position, stop)
  if (state === 'here') {
    return ['here', `<p class="here">You’re here.</p><button class="go" type="button" data-do="unlock" data-stop="${number}">Unlock stop ${number}</button>`]
  }
  if (state === 'rough') {
    return ['rough', `<p class="problem">Your phone is only giving a rough location, so this could be the place. Turn on Precise Location for your browser, then check again.</p>${check('Check again')}`]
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

  const jump = $('.jump')
  jump.hidden = !reached
  if (reached) {
    const next = Math.min(reached + 1, stops.length)
    jump.href = `#stop-${next}`
    jump.textContent = reached < stops.length ? `Next: stop ${next}, ${stops[next - 1].town}` : 'All eight stops unlocked'
  }
  $('.reset').hidden = !reached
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
  $(`#stop-${number} .quote`).scrollIntoView({ block: 'center', behavior: reducedMotion.matches ? 'auto' : 'smooth' })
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

document.addEventListener('click', ({ target }) => {
  const button = target.closest('button')
  if (!button) return
  if (button.dataset.do === 'check') watch()
  if (button.dataset.do === 'unlock') unlock(Number(button.dataset.stop))
  if (button.matches('.door')) {
    button.classList.remove('nope')
    void button.offsetWidth // restarts the wobble
    button.classList.add('nope')
    announce(button.getAttribute('aria-label'))
  }
  if (button.matches('.reset') && confirm('Cover every stop after the first and lose your stamps?')) {
    unlocked = {}
    save()
    draw()
    scrollTo({ top: 0 })
  }
})

// The GPS is hard on a battery, so it rests while the page is out of sight.
let resume = false
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    resume = watching !== null
    stopWatching()
  } else if (resume) {
    watch()
  }
})

draw()
if (location.hash) $(location.hash.replace(/[^#\w-]/g, ''))?.scrollIntoView()
navigator.permissions
  ?.query({ name: 'geolocation' })
  .then(({ state }) => state === 'granted' && watch())
  .catch(() => {})

// Keeps the page working where there's no reception, which is most of the trail.
if ('serviceWorker' in navigator && (!testing || testing.has('offline'))) navigator.serviceWorker.register('sw.js')
