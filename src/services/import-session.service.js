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

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const transient = error => [408,502,503,504].includes(error?.status) ||
    (!error?.status && error?.name === 'ApiError');
const MAX_PART_BYTES = 900 * 1024;
async function partRequest(json, gzip) {
    const payload = '{"rows":' + json + '}';
    const config = { timeout: 120000 };
    if (gzip && payload.length > 32768 && typeof CompressionStream === 'function') {
        const blob = new Blob([payload], {type:'application/json'});
        const body = await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob();
        if (body.size < blob.size) return {body:await body.arrayBuffer(), config:{...config, headers:{'Content-Encoding':'gzip'}}};
    }
    return {body:payload,config};
}

async function retryPart(send, retrying) {
    for (let attempt = 0; ; attempt++) {
        try { return await send(); }
        catch (error) {
            if (!transient(error) || attempt >= 2) throw error;
            retrying();
            await wait(500 * 2 ** attempt);
        }
    }
}

function dataOf(response) {
    const data = response?.data?.data;
    if (!data?.session?.id) throw new Error('Missing import confirmation. Check Import history before retrying.');
    return data;
}

async function publish(path, onProgress, total) {
    const deadline = Date.now() + COMMIT_TIMEOUT_MS;
    let send = true, attempts = 0, lastAttempt;
    while (Date.now() < deadline) {
        if (send) {
            onProgress({ phase:'commit', total, indeterminate:true, label:'Validating and saving report…' });
            lastAttempt = Date.now();
            attempts++;
            try {
                const {session} = dataOf(await http.post(path + '/commit', {}, {timeout:COMMIT_TIMEOUT_MS}));
                if (session.status === 'committed') return session;
            } catch (error) {
                if (!transient(error) && !['IMPORT_COMMIT_UNCONFIRMED','IMPORT_IN_PROGRESS'].includes(error?.code)) throw error;
            }
        }
        onProgress({ phase:'check', total, indeterminate:true, label:'Checking whether the report was saved…' });
        let session;
        try {
            session = dataOf(await retryPart(() => http.get(path), () => {})).session;
        } catch (error) {
            if (!transient(error)) throw error;
            break;
        }
        if (session.status === 'committed') return session;
        if (!['staging','committing'].includes(session.status))
            throw new Error(session.error || 'Upload stopped. Check Import history before retrying.');
        // Only the original session can be retried. Give the server lease time to expire after a crash.
        send = (session.status === 'staging' && attempts < 3) ||
            (session.status === 'committing' && attempts < 3 && Date.now() - lastAttempt >= 32000);
        if (!send && session.status === 'staging') break;
        await wait(send ? 1000 : 3000);
    }
    throw new Error('Save unconfirmed. Check Import history when connected. Retry with the same file to resume.');
}

// Serialize in bounded slices, preserving the original whole-file fingerprint across chunk sizes.
async function prepare(module, rows, chunkSize) {
    const parts = [];
    const add = slice => {
        const json = JSON.stringify(slice);
        if (new Blob([json]).size + 9 <= MAX_PART_BYTES) {
            parts.push({json, count:slice.length});
        } else {
            if (slice.length === 1) throw new Error('A report row exceeds the upload limit. Check the source file.');
            const mid = Math.floor(slice.length / 2);
            add(slice.slice(0, mid));
            add(slice.slice(mid));
        }
    };
    for (let i = 0; i < rows.length; i += chunkSize) {
        add(rows.slice(i, i + chunkSize));
        await wait(0);
    }
    const content = parts.map(p => p.json.slice(1,-1)).join(',');
    const fileHash = await sha256Hex(`[${JSON.stringify(module)},[${content}]]`);
    return {parts, fileHash};
}

export async function importFileInSession({ module, rows, chunkSize = 2000, fileName = '', options = {}, force = false, onProgress = () => {} }) {
    if (!Array.isArray(rows) || !rows.length) throw new Error('No valid rows to upload.');
    const total = rows.length;
    const preparing = label => onProgress({phase:'prepare', total, indeterminate:true, label});
    preparing('Preparing report…');
    const {parts, fileHash} = await prepare(module, rows, Math.max(1,Math.min(2000,chunkSize)));
    const body = {module, fileName, fileHash, totalRows:total, chunkCount:parts.length, options, force, layout:'bounded-v1'};
    let created;
    try {
        created = dataOf(await retryPart(() => http.post('/imports/sessions', body), () => preparing('Reconnecting…')));
    } catch (error) {
        if (!transient(error)) throw error;
        throw new Error('Could not start the upload. Check your connection and retry the same file.');
    }
    if (created.duplicate) return created;
    const path = '/imports/sessions/' + created.session.id;
    if (created.session.status !== 'committing') {
        const received = new Set(created.receivedChunks ?? []);
        let done = parts.reduce((n,p,i) => n + (received.has(i) ? p.count : 0), 0);
        const progress = (prefix = 'Uploaded') => onProgress({phase:'upload', done, total,
            label:`${prefix} ${done.toLocaleString('en-IN')} of ${total.toLocaleString('en-IN')} rows`});
        progress();
        let next = 0, failure;
        async function upload() {
            while (!failure && next < parts.length) {
                const index = next++;
                if (received.has(index)) continue;
                const {json,count} = parts[index];
                try {
                    const {body,config} = await partRequest(json, created.gzip);
                    const response = await retryPart(() => http.put(path + '/chunks/' + index, body, config),
                        () => progress('Reconnecting. Uploaded'));
                    const ack = response?.data?.data;
                    if (ack?.index !== index || ack.received !== count) throw new Error('Upload part unconfirmed. Retry the same file.');
                    done += count;
                    progress();
                } catch (error) { failure ??= error; }
            }
        }
        // Every part waits for the database several times, so four travel together.
        await Promise.all([upload(),upload(),upload(),upload()]);
        if (failure) {
            if (!transient(failure)) throw failure;
            throw new Error(`Connection interrupted after ${done} of ${total} rows were confirmed. Retry the same file to resume.`);
        }
    }
    const session = await publish(path, onProgress, total);
    return {duplicate:!!session.result?.duplicateReport, session};
}

export async function downloadImportIssues({id,count}) {
    const rows=[];
    while (rows.length<count) {
        const response=await http.get('/imports/sessions/'+encodeURIComponent(id)+'/issues',{params:{offset:rows.length}});
        const items=response.data.data.items;
        if (!items?.length) throw new Error('Review data is incomplete. Choose the report again.');
        rows.push(...items);
    }
    // JSON preserves exact ERP headings, leading zeros and nested candidate
    // lines without evaluating spreadsheet formulas from an uploaded cell.
    const url=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}));
    const link=document.createElement('a');
    link.href=url;
    link.download='ERP-review-'+id+'.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
}
