import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrival, isUncovered, metresBetween, sayDistance } from './trail.js'
import { stops } from './stops.js'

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

test('a vague fix never unlocks a stop', () => {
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

test('only the first stop shows until something is unlocked', () => {
  const showing = (unlocked) => stops.map((_, i) => i + 1).filter((n) => isUncovered(n, unlocked))
  assert.deepEqual(showing({}), [1])
  assert.deepEqual(showing({ 1: 'x' }), [1, 2])
  assert.deepEqual(showing({ 1: 'x', 4: 'x' }), [1, 2, 3, 4, 5])
  assert.deepEqual(showing({ 8: 'x' }), [1, 2, 3, 4, 5, 6, 7, 8])
})

test('every stop is in the South Island, runs north to south, and is out of reach of the others', () => {
  stops.forEach((stop, i) => {
    assert.ok(stop.lat < -41 && stop.lat > -46.7 && stop.lon > 166 && stop.lon < 174.5, stop.shop)
    if (i) assert.ok(stop.lat < stops[i - 1].lat, stop.shop)
    stops.slice(i + 1).forEach((other) => assert.ok(metresBetween(stop, other) > 5000))
  })
})
