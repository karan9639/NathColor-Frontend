import assert from 'node:assert/strict';
import test from 'node:test';
import {filterGreigeRows, summarizeGreige, unifiedGreigeRows} from '../src/utils/unified-greige.js';

test('balances kept from an earlier report are never shown as current stock', () => {
  const rows = unifiedGreigeRows([{fabricName:'A', uom:'KGS', currentStock:10}, {fabricName:'B', uom:'KGS', currentStock:90, retainedStock:true}], []);
  assert.deepEqual(filterGreigeRows(rows, 'all', 'all').map(row => row.fabricName), ['A']);
  assert.deepEqual(filterGreigeRows(rows, 'all', 'positive').map(row => row.fabricName), ['A']);
  assert.deepEqual(filterGreigeRows(rows, 'all', 'retained').map(row => row.fabricName), ['B']);
  assert.equal(summarizeGreige(filterGreigeRows(rows, 'all', 'all')).total, 10);
});
