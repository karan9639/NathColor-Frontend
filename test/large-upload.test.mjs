import test from 'node:test';
import assert from 'node:assert/strict';
import { fileBody, sendInParts, uploadExpired, withFile } from '../src/services/http/large-upload.js';

// A small server double: it keeps the parts, and refuses the attempts it is told to refuse.
function server(partSize, refuse = () => null) {
  const files = new Map(), calls = [];
  return { files, calls, client: {
    async post(_url, body) { const id = 'id-' + (files.size + 1); files.set(id, { ...body, parts: [] }); return { data: { data: { id, partSize, parts: Math.ceil(body.size / partSize) } } }; },
    async put(url, part) {
      const [, id, index] = /\/uploads\/(.+)\/(\d+)$/.exec(url); calls.push(+index);
      const error = refuse(+index, calls.filter(i => i === +index).length); if (error) throw error;
      files.get(id).parts[index] = part; return {};
    } } };
}

test('a large file arrives complete although parts fail for a moment, and a refusal ends the upload', async () => {
  const bytes = crypto.getRandomValues(new Uint8Array(10_500)), blob = new Blob([bytes]);
  const s = server(1000, (index, attempt) => index === 4 && attempt < 3 ? { status: 503 } : index === 7 && attempt === 1 ? new Error('connection') : null);
  const seen = [], id = await sendInParts(blob, { name: 'x.xlsm', client: s.client, pause: async () => {}, progress: e => seen.push(e.progress) });
  assert.deepEqual(new Uint8Array(await new Blob(s.files.get(id).parts).arrayBuffer()), bytes);
  assert.equal(s.files.get(id).sha256.length, 64); assert.equal(seen.at(-1), 1); assert.equal(s.calls.filter(i => i === 4).length, 3);
  const refused = server(1000, index => index === 2 ? { status: 410 } : null);
  await assert.rejects(sendInParts(blob, { client: refused.client, pause: async () => {} }), error => error.status === 410);
  assert.equal(refused.calls.filter(i => i === 2).length, 1);
});

test('only files above the host limit go in parts, once for the check and the import, and again when the server dropped them', async () => {
  const small = new Blob(['a']); assert.equal((await fileBody(small)).body, small);
  const large = new Blob([new Uint8Array(4_000_001)]), s = server(3 * 1024 * 1024), options = { client: s.client };
  const ids = [], answer = async (body, headers) => { assert.equal(body, null); ids.push(headers['x-upload-id']); return ids.length === 2 ? { ok: false, code: 'UPLOAD_EXPIRED' } : { ok: true }; };
  await withFile(large, options, answer, uploadExpired); assert.equal((await withFile(large, options, answer, uploadExpired)).ok, true);
  assert.deepEqual(ids, ['id-1', 'id-1', 'id-2']);
});
