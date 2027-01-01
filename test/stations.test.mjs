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

test('the shared scan controls show only assigned stations and count distinct saved lots', async t => {
  globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  const { createServer } = await import('vite');
  const { createElement:h } = await import('react');
  const { renderToStaticMarkup:render } = await import('react-dom/server');
  const { MemoryRouter } = await import('react-router');
  const vite = await createServer({ server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error',optimizeDeps:{noDiscovery:true} });
  t.after(()=>vite.close());
  const { LotScanner, ScanHistory } = await vite.ssrLoadModule('/src/components/production/lot-scanner.jsx');
  const controls = stations=>render(h(MemoryRouter,null,h(LotScanner,{stage:stations[0],stations,value:''})));
  const one = controls(stationsOf({stations:['closing']}));
  assert.equal(one.match(/Dye-house closing/g).length,1);
  assert.doesNotMatch(one,/<select/);
  assert.match(one,/Scan QR.*Job Card, Manual Lot No. or lot.*Find/);
  const multi = controls(stationsOf({stations:['jet','closing']}));
  assert.equal(multi.match(/<option/g).length,2);
  assert.doesNotMatch(multi,/Rope opening/);
  assert.equal(controls(SCAN_STATIONS).match(/<option/g).length,SCAN_STATIONS.length);
  const row={ref:'ABC',day:46000,station:'Jet loading',at:'10:00'};
  const history=render(h(ScanHistory,{recent:[row,row,{...row,day:46001}],operator:true}));
  assert.match(history,/<details/);
  assert.match(history,/2 lots/);
});
