# Te Araroa Pie Trail

Eight pie stops from Havelock to Invercargill, made from the Pie Trail poster. It's a carousel that opens at your next stop, with the ones you've been to before it and the rest covered up after it, like an advent calendar. When your phone says you're at the shop you can unlock a quote and a dated stamp, and the next stop is uncovered. Until then it tells you how far you have to go.

It only runs from a phone's home screen. In a browser the page is just instructions for saving it there. It asks for location as soon as it opens.

It's a static site with nothing to install or build.

## Running it

    npm start     # http://localhost:4173
    npm test

On localhost, add one of these to the address to get past the save instructions. They do nothing on the live site.

- `?app` opens the trail, with stop 1 moved to wherever you are so you can unlock it from your chair.
- `?real` opens it with stop 1 left in Havelock.
- `?at=3` stands you at stop 3. `?at=-43.5,172.6` stands you anywhere else.
- `?offline` saves the page for use with no reception, as the live site does.

"Cover everything up and start again", under Map, clears your progress.

## Changing it

- `stops.js` has the shops, their coordinates, hours and quotes.
- `trail.js` has the rules: you've arrived within 200 metres of the shop, and reaching a later shop uncovers the ones before it.
- `saving.js` has the instructions for saving it to a home screen.
- `sw.js` keeps the page working with no reception. Add any new file to its list.

## Putting it online

It's on GitHub Pages at https://pietrail.dowse.nz. Pushing to `main` puts it live a minute or two later. The address is set in `CNAME`, and its DNS record is in Cloudflare.

It must stay on HTTPS or phones won't share their location.

Progress is kept in the browser's own storage, so it doesn't follow somebody to a new phone. The coordinates and quotes are in `stops.js` for anybody who looks at the source.

The shop coordinates came from OpenStreetMap and business listings in December 2026. The fonts are Fraunces and Inter, under the licence in `fonts/OFL.txt`.
