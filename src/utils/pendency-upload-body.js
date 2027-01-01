import { loadModule } from './lazy-page.js';
// Keep large HTML exports within the hosted API request limit.
export async function pendencyUploadBody(file) {
  if (file.size <= 4_000_000) return { body: file, headers: {} };
  let zipped;
  if (typeof CompressionStream === 'function') {
    zipped = await new Response(file.stream().pipeThrough(new CompressionStream('gzip'))).blob();
  } else {
    const { gzipSync } = await loadModule(() => import('fflate'));
    zipped = new Blob([gzipSync(new Uint8Array(await file.arrayBuffer()))]);
  }
  return zipped.size < file.size ? { body: zipped, headers: { 'x-gzip': '1' } } : { body: file, headers: {} };
}
