// A test trail around Wellington Hospital, to try the app on foot without walking
// to Havelock. It borrows the pie trail's quotes. Coordinates are from OpenStreetMap.
import { stops as pieStops } from '../stops.js'

export const savedAs = 'pie-trail-hospital'
export const signOff = 'That’s all eight.'

// These stops are about 100 metres apart, so you have to get closer than on the pie trail.
export const rules = { within: 30, slack: 15, rough: 100 }

const spots = [
  { town: 'Hospital Road', shop: 'NZ Blood Donor Centre', note: 'The north end of the loop.', lat: -41.30669, lon: 174.77888 },
  { town: 'Riddiford Street', shop: 'Frank’s Coffee', note: 'On the footpath outside.', lat: -41.30744, lon: 174.77815 },
  { town: 'Riddiford Street', shop: 'Main entrance', note: 'Outside the front doors.', lat: -41.30881, lon: 174.77897 },
  { town: 'Hospital grounds', shop: 'Old Hospital Archway', note: 'Behind the main building.', lat: -41.30867, lon: 174.78012 },
  { town: 'Hospital grounds', shop: 'Otago School of Medicine', note: 'On the path outside.', lat: -41.30979, lon: 174.78085 },
  { town: 'Hospital grounds', shop: 'Emergency Department', note: 'Outside is close enough. Keep clear of the doors.', lat: -41.31008, lon: 174.77961 },
  { town: 'Mein Street', shop: 'Newtown School', note: 'On the Mein Street side.', lat: -41.3109, lon: 174.78008 },
  { town: 'Riddiford Street', shop: 'Bebemos', note: 'On the corner of Hall Street.', lat: -41.31099, lon: 174.77879 },
]

export const stops = spots.map((spot, i) => ({
  ...spot,
  address: 'Show on a map',
  mapQuery: `${spot.lat},${spot.lon}`,
  quote: pieStops[i].quote,
}))
