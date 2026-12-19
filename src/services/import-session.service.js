import { http } from '@/services/http/client';

// Staged upload of one ERP file: parts are sent, then the server validates the WHOLE file and
// publishes it once (one receipt). Re-sending the same file is recognised and not imported twice.

const COMMIT_TIMEOUT_MS = 10 * 60 * 1000;

// crypto.subtle exists only on https/localhost; factory PCs may open the app over plain http on the LAN.
function sha256Fallback(bytes) {
    const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
    const H = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
    const len = bytes.length, total = Math.ceil((len + 9) / 64) * 64;
    const buf = new Uint8Array(total); buf.set(bytes); buf[len] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(total - 8, Math.floor(len / 0x20000000)); view.setUint32(total - 4, (len << 3) >>> 0);
    const W = new Uint32Array(64);
    const r = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < total; o += 64) {
        for (let i = 0; i < 16; i++) W[i] = view.getUint32(o + i * 4);
        for (let i = 16; i < 64; i++) {
            const s0 = r(W[i-15], 7) ^ r(W[i-15], 18) ^ (W[i-15] >>> 3), s1 = r(W[i-2], 17) ^ r(W[i-2], 19) ^ (W[i-2] >>> 10);
            W[i] = (W[i-16] + s0 + W[i-7] + s1) >>> 0;
        }
        let [a, b, c, d, e, f, g, h] = H;
        for (let i = 0; i < 64; i++) {
            const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) >>> 0;
            const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
            h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
        }
        H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    return [...H].map(x => x.toString(16).padStart(8, '0')).join('');
}

export async function sha256Hex(text) {
    const bytes = new TextEncoder().encode(String(text));
    if (globalThis.crypto?.subtle) {
        const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
        return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return sha256Fallback(bytes);
}

const unwrap = res => res?.data?.data ?? {};
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Upload rows of one ERP file as a single import.
 * Returns { duplicate, session } — session.result holds created/updated/unchanged/stale/archived.
 * onProgress({ phase: 'upload'|'commit', done, total })
 */
export async function importFileInSession({ module, rows, chunkSize = 500, fileName = '', options = {}, force = false, onProgress = () => {} }) {
    if (!Array.isArray(rows) || !rows.length) throw new Error('No valid rows to upload.');
    const size = Math.max(1, Math.min(2000, chunkSize));
    const chunks = [];
    for (let i = 0; i < rows.length; i += size) chunks.push(rows.slice(i, i + size));
    const fileHash = await sha256Hex(JSON.stringify([module, rows]));
    const created = unwrap(await http.post('/imports/sessions', { module, fileName, fileHash, totalRows: rows.length, chunkCount: chunks.length, options, force }));
    if (created.duplicate) return { duplicate: true, session: created.session };
    const id = created.session.id;
    const already = new Set(created.receivedChunks ?? []);
    onProgress({ phase: 'upload', done: already.size, total: chunks.length });
    let done = already.size;
    for (const [index, part] of chunks.entries()) {
        if (already.has(index)) continue;
        await http.put(`/imports/sessions/${id}/chunks/${index}`, { rows: part });
        onProgress({ phase: 'upload', done: ++done, total: chunks.length });
    }
    onProgress({ phase: 'commit', done: chunks.length, total: chunks.length });
    try {
        const committed = unwrap(await http.post(`/imports/sessions/${id}/commit`, {}, { timeout: COMMIT_TIMEOUT_MS }));
        // The server also says `duplicate` when this same upload was already saved (a repeated request).
        // Its counts are the real result of this upload.
        return { duplicate: false, session: committed.session };
    } catch (error) {
        // A dropped connection does not mean the save failed: ask the server.
        if (error?.status) throw error;
        for (let i = 0; i < 200; i++) {
            const state = unwrap(await http.get(`/imports/sessions/${id}`)).session;
            if (state?.status === 'committed') return { duplicate: false, session: state };
            if (state?.status !== 'committing') throw new Error(state?.error || 'Saving did not finish. Upload the file again; already saved lines are not duplicated.');
            await wait(3000);
        }
        throw new Error('Saving is taking unusually long. Check ERP Imports later before uploading again.');
    }
}
