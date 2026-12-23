// A test trail in Newtown, to try the app on foot without walking to Havelock. Its
// lines are for the walk to work on Christmas Eve. Coordinates are from OpenStreetMap.

// Change the number when the stops change, or old progress lands on the wrong ones.
export const savedAs = 'pie-trail-hospital-2'
export const signOff = '<span lang="mi">Meri Kirihimete.</span>'

// Street corners are closer together than towns, so you have to get closer too.
export const rules = { within: 30, slack: 15, rough: 100 }

const spots = [
  {
    town: 'Newtown',
    shop: 'Seddon Terrace',
    note: 'The start.',
    line: 'Nobody remembers what got done on Christmas Eve.',
    lat: -41.3118,
    lon: 174.78698,
  },
  {
    town: 'Newtown',
    shop: 'Coromandel Street',
    note: 'The corner with Mein Street.',
    line: 'You’ve survived every other workday this year. This one has mince pies.',
    lat: -41.30983,
    lon: 174.78561,
  },
  {
    town: 'Newtown',
    shop: 'Owen Street',
    note: 'The corner with Mein Street.',
    line: 'Santa’s on a night shift with two billion stops and no lunch break. You’ve got this.',
    lat: -41.31018,
    lon: 174.78361,
  },
  {
    town: 'Newtown',
    shop: 'Daniell Street',
    note: 'The corner with Mein Street.',
    line: 'If it can wait until January, it’s officially a January problem.',
    lat: -41.31053,
    lon: 174.78154,
  },
  {
    town: 'The hospital',
    shop: 'Grace Neill Block',
    note: 'The finish.',
    line: 'Be the out-of-office you wish to see in the world.',
    lat: -41.30821,
    lon: 174.78059,
    within: 45, // the building is 60 metres across, so this reaches all of it
  },
]

export const stops = spots.map(({ line, ...spot }) => ({
  ...spot,
  address: 'Show on a map',
  mapQuery: `${spot.lat},${spot.lon}`,
  quote: { text: line },
}))
