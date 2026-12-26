// The web host refuses a request above 4.5 MB. A larger file is sent in parts first; the import then names it by its id.
export const DIRECT_LIMIT = 4_000_000;
const AT_ONCE = 3, TRIES = 4;
const sent = new WeakMap(); // the same prepared file serves the check and the import

const checksum = async blob => {
  if (!globalThis.crypto?.subtle) return undefined; // only on a plain http address
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map(byte => byte.toString(16).padStart(2, '0')).join('');
};
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function sendInParts(blob, { name = '', signal, progress, client, pause = wait } = {}) {
  client ??= (await import('./client.js')).http;
  const { data } = await client.post('/uploads', { size: blob.size, name, sha256: await checksum(blob) }, { signal });
  const { id, parts, partSize } = data.data;
  let next = 0, done = 0;
  const work = async () => {
    while (next < parts) {
      const index = next++;
      for (let attempt = 1; ; attempt++) {
        signal?.throwIfAborted();
        try {
          await client.put(`/uploads/${id}/${index}`, blob.slice(index * partSize, (index + 1) * partSize),
            { signal, timeout: 180_000, headers: { 'content-type': 'application/octet-stream' } });
          break;
        } catch (error) {
          // A part can always be sent again: it replaces itself. A refusal is final.
          const temporary = !error?.status || error.status === 429 || error.status >= 500 || error.status === 408;
          if (signal?.aborted || !temporary || attempt >= TRIES) throw error;
          await pause(700 * 2 ** (attempt - 1));
        }
      }
      progress?.({ progress: ++done / parts });
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, parts) }, work));
  return id;
}

/** {body, headers} for a request with this file: the file itself, or the id of the file sent in parts. */
export async function fileBody(blob, options = {}) {
  if (blob.size <= DIRECT_LIMIT) return { body: blob, headers: {}, forget() {} };
  if (!sent.has(blob)) {
    const sending = sendInParts(blob, options);
    sent.set(blob, sending);
    sending.catch(() => sent.delete(blob));
  }
  return { body: null, headers: { 'x-upload-id': await sent.get(blob) }, forget: () => sent.delete(blob) };
}

/** Runs request(body, headers). A file the server no longer keeps is sent once more. */
export async function withFile(blob, options, request, expired) {
  const first = await fileBody(blob, options);
  try {
    const result = await request(first.body, first.headers);
    if (!first.headers['x-upload-id'] || !expired(result)) return result;
  } catch (error) {
    if (!first.headers['x-upload-id'] || !expired(error)) throw error;
  }
  first.forget();
  const again = await fileBody(blob, options);
  return request(again.body, again.headers);
}
export const uploadExpired = result => result?.code === 'UPLOAD_EXPIRED';
