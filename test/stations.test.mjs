// The scan stations an account sees come from the stations the server gives it; nothing else opens for a station operator.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SCAN_STATIONS, stationPath, stationsOf } from '../src/constants/production-stages.js';

test('an account sees its own stations in the order of the process', () => {
  const titles = user => stationsOf(user).map(station => station.act);
  assert.deepEqual(titles({ stations: [] }), []);
  assert.deepEqual(titles({ stations: ['closing', 'jet'] }), ['jet', 'closing']);
  assert.equal(new Set(titles({ stations: SCAN_STATIONS.map(station => station.act) })).size, new Set(SCAN_STATIONS.map(station => station.act)).size);
  assert.deepEqual(titles(null), []);
});
test('every station has its own address', () => {
  const paths = SCAN_STATIONS.map(stationPath);
  assert.equal(new Set(paths).size, paths.length);
  assert.ok(paths.every(path => /^\/(production|planning)\//.test(path)), paths.join());
});
