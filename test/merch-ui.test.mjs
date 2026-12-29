import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createServer } from 'vite';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
let vite;
before(async () => {
  vite = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true },
  });
});
after(() => vite.close());

const accounts = [
  { id: 'internal-one', name: 'Anjali', loginId: 'anjali.login' },
  { id: 'internal-two', name: 'Ravi', loginId: 'ravi.a' },
  { id: 'internal-three', name: 'Ravi', loginId: 'ravi.b' },
];
test('selected chips are removable and only duplicate names require login labels', async () => {
  const { default: Picker } = await vite.ssrLoadModule('/src/components/merch/account-picker.jsx');
  const html = renderToStaticMarkup(
    h(Picker, { label: 'Merchandiser view', accounts, selected: accounts.map((a) => a.id), change() {} }),
  );
  for (const name of ['Anjali', 'Ravi · ravi.a', 'Ravi · ravi.b'])
    assert.ok(html.includes('aria-label="Remove ' + name + '"'));
  assert.doesNotMatch(html, /internal-|anjali.login|Select accounts/);
});

async function directory(manage, verify) {
  const { default: Page } = await vite.ssrLoadModule('/src/pages/customer-assignments.jsx');
  const { AuthContext } = await vite.ssrLoadModule('/src/context/AuthContext.jsx');
  const client = new QueryClient();
  client.setQueryData(['customer-assignments'], {
    manage,
    verify,
    accounts,
    customers: [
      { id: 'customer-one', name: 'Shared mill', owners: ['internal-one', 'internal-two'], aliases: [] },
      { id: 'customer-two', name: 'Other mill', owners: [], aliases: [] },
    ],
    review: manage ? [{ customer: 'Other mill', merch: 'Old label' }] : [],
  });
  return renderToStaticMarkup(
    h(
      AuthContext.Provider,
      { value: { user: { id: manage ? 'manager' : 'internal-one' } } },
      h(QueryClientProvider, { client }, h(Page)),
    ),
  );
}
test('merchandisers start on their customers with self-service controls only', async () => {
  const html = await directory(false, false);
  assert.match(html, /My Customers/);
  assert.match(html, /Shared mill/);
  assert.match(html, /Remove me/);
  assert.doesNotMatch(html, /Other mill|Choose merchandisers|Needs Verification|Remove Ravi|internal-/);
});
test('assignment managers can review legacy labels and add or remove individual owners', async () => {
  for (const verify of [false, true]) {
    const html = await directory(true, verify);
    assert.match(html, /Choose merchandisers/);
    assert.match(html, /Needs Verification/);
    assert.match(html, /Assign to Other mill/);
    assert.match(html, /Remove Ravi · ravi.a from Shared mill/);
    assert.doesNotMatch(html, /internal-|anjali.login/);
  }
});

test('Excel upload shows the chosen workbook and actual transfer progress', async () => {
  const { ImportFile } = await vite.ssrLoadModule('/src/components/merch/request-import.jsx');
  const html = renderToStaticMarkup(
    h(ImportFile, {
      file: { name: 'requests.xlsx' },
      busy: true,
      progress: 43,
    }),
  );
  assert.match(html, /requests.xlsx/);
  assert.match(html, /<progress[^>]*value="43"/);
  assert.doesNotMatch(html, /textarea/);
});

test('Excel preview identifies each validation group and the matched ERP order', async () => {
  const { ImportPreview } = await vite.ssrLoadModule('/src/components/merch/request-import.jsx');
  const rows = [
    {
      ok: true,
      validation: 'valid',
      oid: '0012',
      order: 'SO-12',
      first: 'Y',
      day: 46500,
      cust: 'Test mill',
      qty: 45,
      uom: 'KG',
    },
    { ok: false, validation: 'invalid', error: 'Missing date' },
    { ok: false, validation: 'duplicate', error: 'Repeats row 1' },
    { ok: false, validation: 'conflict', error: 'Different date' },
  ];
  const html = renderToStaticMarkup(
    h(ImportPreview, { rows, iso: () => '2027-04-23', file: { name: 'requests.xlsx' } }),
  );
  for (const label of [
    'Valid 1',
    'Invalid 1',
    'Duplicate 1',
    'Conflict 1',
    'SO-12',
    '0012',
    'Test mill',
    '45 KG',
    'FIRST + DYE ON',
    'Repeats row 1',
    'Issues only',
  ])
    assert.ok(html.includes(label), label);
});
