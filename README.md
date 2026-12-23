# Te Araroa Pie Trail

Eight pie stops from Havelock to Invercargill, made from the Pie Trail poster. The first stop is showing and the rest are covered, like an advent calendar. When your phone says you're at the shop you can unlock a quote and a dated stamp, and the next stop is uncovered. Until then the page tells you how far you have to go.

It's a static site with nothing to install or build.

## Running it

    npm start     # http://localhost:4173
    npm test

On localhost, stop 1 moves to wherever you are, so you can unlock it from your chair. The live site always uses the real shop. These help with the rest, and only work on localhost:

- `http://localhost:4173/?real` leaves stop 1 in Havelock.
- `http://localhost:4173/?at=3` stands you at stop 3. `?at=-43.5,172.6` stands you anywhere else.
- `http://localhost:4173/?offline` saves the page for use with no reception, as the live site does.

"Cover everything up and start again", at the bottom of the page, clears your progress.

## Changing it

- `stops.js` has the shops, their coordinates, hours and quotes.
- `trail.js` has the rules: you've arrived within 200 metres of the shop, and reaching a later shop uncovers the ones before it.
- `sw.js` keeps the page working with no reception. Add any new file to its list.

## Putting it online

Any static host works, but it must be HTTPS or phones won't share their location.

Progress is kept in the browser's own storage, so it doesn't follow somebody to a new phone. The coordinates and quotes are in `stops.js` for anybody who looks at the source.

The shop coordinates came from OpenStreetMap and business listings in December 2026. The fonts are Fraunces and Inter, under the licence in `fonts/OFL.txt`.
