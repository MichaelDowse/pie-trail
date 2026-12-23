// A test trail in Newtown, to try the app on foot without walking to Havelock. It
// borrows the pie trail's quotes. Coordinates are from OpenStreetMap.
import { stops as pieStops } from '../stops.js'

// Change the number when the stops change, or old progress lands on the wrong ones.
export const savedAs = 'pie-trail-hospital-2'
export const signOff = 'That’s the lot.'

// Street corners are closer together than towns, so you have to get closer too.
export const rules = { within: 30, slack: 15, rough: 100 }

const spots = [
  { town: 'Newtown', shop: 'Seddon Terrace', note: 'The start.', lat: -41.3118, lon: 174.78698 },
  { town: 'Newtown', shop: 'Coromandel Street', note: 'The corner with Mein Street.', lat: -41.30983, lon: 174.78561 },
  { town: 'Newtown', shop: 'Owen Street', note: 'The corner with Mein Street.', lat: -41.31018, lon: 174.78361 },
  { town: 'Newtown', shop: 'Daniell Street', note: 'The corner with Mein Street.', lat: -41.31053, lon: 174.78154 },
  // The building is 60 metres across, so this reaches all of it.
  { town: 'The hospital', shop: 'Grace Neill Block', note: 'The finish.', lat: -41.30821, lon: 174.78059, within: 45 },
]

export const stops = spots.map((spot, i) => ({
  ...spot,
  address: 'Show on a map',
  mapQuery: `${spot.lat},${spot.lon}`,
  quote: pieStops[i].quote,
}))
