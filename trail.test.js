import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrival, metresBetween, nextStop, sayDistance } from './trail.js'
import { stops } from './stops.js'
import { stops as spots, rules } from './hospital/stops.js'

const north = (stop, metres, accuracy = 10) => ({ lat: stop.lat + metres / 111195, lon: stop.lon, accuracy })

test('distance between two known places', () => {
  const wellington = { lat: -41.2866, lon: 174.7756 }
  const christchurch = { lat: -43.5321, lon: 172.6362 }
  assert.ok(Math.abs(metresBetween(wellington, christchurch) - 304000) < 3000)
})

test('you arrive within 200 metres of the shop', () => {
  assert.equal(arrival(north(stops[0], 0), stops[0]).state, 'here')
  assert.equal(arrival(north(stops[0], 190), stops[0]).state, 'here')
  assert.equal(arrival(north(stops[0], 230), stops[0]).state, 'away')
})

test('a vague fix never opens a quote', () => {
  assert.equal(arrival(north(stops[0], 0, 3000), stops[0]).state, 'rough')
  assert.equal(arrival(north(stops[0], 2500, 3000), stops[0]).state, 'rough')
  assert.equal(arrival(north(stops[0], 50000, 3000), stops[0]).state, 'away')
  assert.equal(arrival(north(stops[0], 320, 450), stops[0]).state, 'away')
})

test('distances read the way you would say them', () => {
  assert.equal(sayDistance(3), '10 m')
  assert.equal(sayDistance(848), '850 m')
  assert.equal(sayDistance(999), '1.0 km')
  assert.equal(sayDistance(8420), '8.4 km')
  assert.equal(sayDistance(9960), '10 km')
  assert.equal(sayDistance(1214000), '1,214 km')
})

test('the next stop is the one after the furthest you have been', () => {
  assert.equal(nextStop({}, 8), 1)
  assert.equal(nextStop({ 1: 'x' }, 8), 2)
  assert.equal(nextStop({ 1: 'x', 4: 'x' }, 8), 5)
  assert.equal(nextStop({ 8: 'x' }, 8), 8)
})

test('every stop is in the South Island, runs north to south, and is out of reach of the others', () => {
  stops.forEach((stop, i) => {
    assert.ok(stop.lat < -41 && stop.lat > -46.7 && stop.lon > 166 && stop.lon < 174.5, stop.shop)
    if (i) assert.ok(stop.lat < stops[i - 1].lat, stop.shop)
    stops.slice(i + 1).forEach((other) => assert.ok(metresBetween(stop, other) > 5000))
  })
})

test('the hospital stops are far enough apart that only one opens at a time', () => {
  const reach = (spot) => (spot.within ?? rules.within) + rules.slack
  spots.forEach((spot, i) => {
    assert.ok(spot.quote.text)
    spots.slice(i + 1).forEach((other) => assert.ok(metresBetween(spot, other) > reach(spot) + reach(other), `${spot.shop} and ${other.shop}`))
  })
})

test('at the hospital you have to get closer', () => {
  assert.equal(arrival(north(spots[0], 25), spots[0], rules).state, 'here')
  assert.equal(arrival(north(spots[0], 40, 30), spots[0], rules).state, 'here')
  assert.equal(arrival(north(spots[0], 50, 30), spots[0], rules).state, 'away')
  assert.equal(arrival(north(spots[0], 20, 150), spots[0], rules).state, 'rough')
  assert.equal(arrival(north(spots.at(-1), 50), spots.at(-1), rules).state, 'here')
})
