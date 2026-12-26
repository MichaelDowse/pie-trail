# Te Araroa Pie Trail

Eight pie stops from Havelock to Invercargill, made from the Pie Trail poster. It's a carousel that opens at your next stop, and you can swipe to any of the others. Each stop tells you how far away it is and has a quote behind a door, like an advent calendar. When your phone says you're at the shop the door opens and the quote gets a dated stamp.

It only runs from a phone's home screen. In a browser the page is just instructions for saving it there. It asks for location as soon as it opens.

It's a static site with nothing to install or build.

## Running it

    npm start     # http://localhost:4173
    npm test

On localhost, add one of these to the address to get past the save instructions. They do nothing on the live site.

- `?app` opens the trail, with stop 1 moved to wherever you are so its quote opens without leaving your chair.
- `?real` opens it with stop 1 left in Havelock.
- `?at=3` stands you at stop 3. `?at=-43.5,172.6` stands you anywhere else.
- `?offline` saves the page for use with no reception, as the live site does.
- `?relay=http://localhost:4390` sends opened quotes to a relay at that address. Without it, none are sent.

"Cover the quotes and start again", under Map, clears your progress.

## Changing it

- `stops.js` has the shops, their coordinates, hours and quotes.
- `trail.js` has the rules: you've arrived within 200 metres of the shop, and your next stop is the one after the furthest you've been.
- `saving.js` has the instructions for saving it to a home screen. On an iPhone they depend on the version of Safari, and any other browser is sent to Safari. Apple's own steps are at https://support.apple.com/guide/iphone/iphea86e5236/ios.
- `sw.js` keeps the page working with no reception. Add any new file to its list, and raise the number in `SAVED` with every change you publish, or phones keep a mix of old and new files.

## The pocket money popup

A couple of seconds after a pie trail quote opens, a popup says pocket money is on its way. It's only words, in `index.html`. The app doesn't send any money, so whoever gets the email has to. The hospital trail doesn't have one.

## Knowing when a quote opens

When a quote opens on the pie trail, `tell.js` sends the stop and the time to the relay, and the relay emails them to the person following along. With no reception, or if the email fails, it waits on the walker's phone and goes the next time the app is open with a signal. The save page and the Map say this happens. The hospital trail doesn't send anything.

The relay is `relay/worker.js`, a Cloudflare Worker called `pie-trail` in Michael's personal account, at https://pie-alerts.dowse.nz. To change it, paste the file into the Worker's editor and deploy. It isn't updated by pushing to GitHub. If a town changes in `stops.js`, change it in the Worker too. A test checks they match.

The address it writes to is the Worker's `FOLLOWER` variable. Keep it out of this repo, which is public. A new address has to be added under Email Routing's destination addresses first, and its owner has to click the link Cloudflare sends them.

Anybody can send the relay a made-up arrival, because its address is in the page's source. It only takes a stop number and a time, and stops after 20 in a day.

## The hospital test

`hospital/` is a second trail for testing on foot, with five stops from Seddon Terrace in Newtown to the hospital's Grace Neill Block. It's at https://pietrail.dowse.nz/hospital/ and saves to a home screen as its own app with its own progress. It runs the same code and styles as the pie trail, so a change to either shows in both. Its own lines, for the walk to work on Christmas Eve, are in `hospital/stops.js`. You have to be within 30 metres of a stop, not 200, because they're street corners. Delete the folder, its lines in `sw.js` and its tests when you've finished with it.

## Putting it online

It's on GitHub Pages at https://pietrail.dowse.nz. Pushing to `main` puts it live a minute or two later. The address is set in `CNAME`, and its DNS record is in Cloudflare.

It must stay on HTTPS or phones won't share their location.

Progress is kept in the browser's own storage, so it doesn't follow somebody to a new phone. The coordinates and quotes are in `stops.js` for anybody who looks at the source.

The shop coordinates came from OpenStreetMap and business listings in December 2026. The fonts are Fraunces and Inter, under the licence in `fonts/OFL.txt`.
