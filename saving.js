// The page somebody sees in a browser: how to save the trail to their home screen.

const icon = (paths) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`
const share = icon('<path d="M12 15V3.5M8 7l4-4 4 4M8 10.5H5.5v10h13v-10H16"/>')
const plus = icon('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>')
const more = icon('<path class="thick" d="M5 12h.01M12 12h.01M19 12h.01"/>')
const pageMenu = icon('<path d="M4 7h16M4 12h16M4 17h10"/>')
const menu = icon('<path class="thick" d="M12 5v.01M12 12v.01M12 19v.01"/>')

const appName = document.querySelector('meta[name="apple-mobile-web-app-title"]').content
const lastStep = `Open <b>${appName}</b> from your home screen and allow location when it asks.`

const addIt = `Scroll down the list and tap ${plus} <b>Add to Home Screen</b>.`
const asAnApp = 'Make sure <b>Open as Web App</b> is on, then tap <b>Add</b>.'
const orShare = `If Safari shows ${share} on its own, tap that instead.`

// Apple moves the Share button about, so the steps depend on the version of Safari.
const safariSteps = (version) =>
  version >= 27
    ? [`Tap ${pageMenu} beside the web address, then ${share} <b>Share</b>. ${orShare}`, addIt, asAnApp, lastStep]
    : version >= 26
      ? [`Tap ${more} beside the web address, then ${share} <b>Share</b>. ${orShare}`, addIt, asAnApp, lastStep]
      : [`Tap ${share} <b>Share</b>.`, addIt, 'Tap <b>Add</b>.', lastStep]

const androidSteps = [`Tap your browser’s ${menu} menu.`, 'Choose <b>Add to Home screen</b> or <b>Install app</b>.', lastStep]

function whichPhone() {
  if (/android/i.test(navigator.userAgent)) return 'android'
  const iPad = /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || iPad ? 'iphone' : null
}

// Every iPhone browser says it's Safari, and then most add their own name. Apps that open
// links inside themselves leave out the version.
const others = { CriOS: 'Chrome', FxiOS: 'Firefox', EdgiOS: 'Edge', 'OPT|OPiOS': 'Opera', 'DuckDuckGo|Ddg': 'DuckDuckGo', GSA: 'the Google app', Instagram: 'Instagram', 'FBAN|FBAV': 'Facebook' }

function whichSafari() {
  const agent = navigator.userAgent
  const other = Object.keys(others).find((token) => new RegExp(`\\b(${token})\\b`).test(agent))
  if (other) return { other: others[other] }
  if (navigator.brave) return { other: 'Brave' }
  const version = /Version\/(\d+).*Safari\//.exec(agent)?.[1]
  return version ? { version: Number(version) } : { other: 'another app' }
}

const numbered = (steps) => `<ol>${steps.map((step) => `<li><span>${step}</span></li>`).join('')}</ol>`

function iphone() {
  const { version, other } = whichSafari()
  if (other) {
    return `<h2>Open this page in Safari</h2>
      <p>You’re in ${other}. To save ${appName} to your home screen, go to <b class="web-address"></b> in Safari.</p>
      <button class="go copy" type="button">Copy the address</button>`
  }
  return `<h2>Save it to your home screen to start</h2>
    ${numbered(safariSteps(version))}
    <p class="fine">Not in the list? Tap <b>Edit Actions</b> at the bottom of it to add it. If you came from a link inside another app, open this page in Safari itself.</p>`
}

const android = () => `<h2>Save it to your home screen to start</h2>
  <button class="go install" type="button" hidden>Add to home screen</button>
  <div class="by-hand">
    ${numbered(androidSteps)}
    <p class="fine">Can’t find it? You may be inside another app. Open this page in Chrome and try again.</p>
  </div>`

const computer = () => `<h2>This one’s for your phone</h2>
  <p>Open <b class="web-address"></b> on your phone, then save it to your home screen. The trail runs from there.</p>`

export function savingSteps(page, testing) {
  const how = page.querySelector('.how')
  const phone = whichPhone()
  page.hidden = false

  how.innerHTML = { iphone, android }[phone]?.() ?? computer()
  how.querySelectorAll('.web-address').forEach((place) => (place.textContent = location.host + location.pathname.replace(/\/$/, '')))
  how.querySelector('.copy')?.addEventListener('click', async ({ target }) => {
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname)
      target.textContent = 'Copied. Now open Safari'
    } catch {
      target.remove() // some apps won't allow it, and the address is there to type
    }
  })
  if (testing) how.insertAdjacentHTML('beforeend', '<p class="fine">This is the test copy, which phones can’t reach. To try it here, <a href="?app">open the trail anyway</a>.</p>')

  // Android can do it in one tap, once it has decided to offer.
  addEventListener('beforeinstallprompt', (event) => {
    if (phone !== 'android') return
    event.preventDefault()
    const button = how.querySelector('.install')
    button.hidden = false
    how.querySelector('.by-hand').hidden = true
    button.onclick = async () => {
      event.prompt()
      const { outcome } = await event.userChoice
      if (outcome === 'accepted') return
      button.hidden = true
      how.querySelector('.by-hand').hidden = false
    }
  })
  addEventListener('appinstalled', () => {
    how.innerHTML = `<h2>Saved</h2><p>${lastStep}</p>`
  })
}
