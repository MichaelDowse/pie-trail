// The page somebody sees in a browser: how to save the trail to their home screen.

const icon = (paths) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`
const share = icon('<path d="M12 15V3.5M8 7l4-4 4 4M8 10.5H5.5v10h13v-10H16"/>')
const plus = icon('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>')
const more = icon('<path class="thick" d="M5 12h.01M12 12h.01M19 12h.01"/>')
const menu = icon('<path class="thick" d="M12 5v.01M12 12v.01M12 19v.01"/>')

const appName = document.querySelector('meta[name="apple-mobile-web-app-title"]').content
const lastStep = `Open <b>${appName}</b> from your home screen and allow location when it asks.`

const phones = {
  iphone: [
    `Tap ${share} <b>Share</b>. In Safari it can be behind the ${more} button.`,
    `Choose ${plus} <b>Add to Home Screen</b>. You may have to scroll down to it.`,
    'Leave <b>Open as Web App</b> on if you see it, then tap <b>Add</b>.',
    lastStep,
  ],
  android: [
    `Tap your browser’s ${menu} menu.`,
    `Choose <b>Add to Home screen</b> or <b>Install app</b>.`,
    lastStep,
  ],
}

function whichPhone() {
  if (/android/i.test(navigator.userAgent)) return 'android'
  const iPad = /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || iPad ? 'iphone' : null
}

export function savingSteps(page, testing) {
  const how = page.querySelector('.how')
  const phone = whichPhone()
  page.hidden = false

  how.innerHTML = phone
    ? `<h2>Save it to your home screen to start</h2>
       <button class="go install" type="button" hidden>Add to home screen</button>
       <div class="by-hand">
         <ol>${phones[phone].map((step) => `<li><span>${step}</span></li>`).join('')}</ol>
         <p class="fine">Can’t find it? You may be inside another app. Open this page in ${phone === 'iphone' ? 'Safari' : 'Chrome'} and try again.</p>
       </div>`
    : `<h2>This one’s for your phone</h2>
       <p>Open <b class="web-address"></b> on your phone, then save it to your home screen. The trail runs from there.</p>`
  if (!phone) how.querySelector('.web-address').textContent = location.host + location.pathname.replace(/\/$/, '')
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
