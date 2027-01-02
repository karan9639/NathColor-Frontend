export function isSignInRequest(url) {
    return /\/user\/login(?:[/?#]|$)/.test(String(url ?? ''));
}
export function isAuthRequest(url) {
    return /\/user\/(?:login|logout|me)(?:[/?#]|$)/.test(String(url ?? ''));
}

const rawError = /<\/?(?:html|body|script|pre)\b|mongodb(?:\+srv)?:\/\/|(?:Mongo\w*Error|TypeError|ReferenceError|SyntaxError|ValidationError|CastError|BSONError)\b|\bE11000\b|\b(?:password|token|secret|authorization)\s*[:=]|\n\s+at\s/i;
const businessErrors = {
    REPLICA_SET_REQUIRED: 'ERP imports need a database replica set. Ask your administrator to check the database.',
    IMPORT_DB_TRANSACTION_UNSUPPORTED: 'ERP imports need database transactions. Ask your administrator to check the database.',
    IMPORT_TRANSACTION_CAPACITY: 'The database could not fit the complete import in memory. Ask your administrator to check database capacity before retrying.',
    IMPORT_COMMIT_UNCONFIRMED: 'The upload result is uncertain. Check Last Imports before uploading again.',
    JOBCARD_LEGACY_INDEX: 'The Job Card index migration is required. Ask your administrator to run it.',
    DATABASE_UNAVAILABLE: 'NathColor cannot reach its database at the moment. This page loads again when the connection is back.',
    DATABASE_NOT_SAVED: 'NathColor cannot reach its database at the moment. Nothing was saved. Try again when the connection is back.',
    DATABASE_OUTCOME_UNKNOWN: 'The connection was lost while saving. Check whether your change was saved before trying again.',
    BACKEND_UNAVAILABLE: 'The NathColor server is not running or is restarting. Try again in a moment.',
    IMPORT_IN_PROGRESS: 'Another import is being saved. Wait a moment and try again.',
};
export function plainMessage(message, fallback = '') {
    if (typeof message !== 'string' || rawError.test(message)) return fallback;
    return message.trim().replace(/\s+/g,' ').slice(0,1000) || fallback;
}
export function supportReference({diagnosticId,code,serverMessage} = {}) {
    const embedded = /\bReference:\s*([a-f0-9-]{4,64})\b/i.exec(String(serverMessage || ''))?.[1];
    return [diagnosticId, embedded, code].find(value=>typeof value==='string' && /^[a-z0-9_-]{3,80}$/i.test(value)) || '';
}
export function httpFailureMessage({status,url,method,serverMessage,code,diagnosticId} = {}) {
    const uncertain = /^(POST|PATCH|PUT|DELETE)$/i.test(method || '');
    const check = uncertain ? ' Check whether your changes were saved before trying again.' : ' Try again.';
    if (code==='ECONNABORTED' || code==='ETIMEDOUT') return 'NathColor took too long to respond.'+check;
    if (status==null) return 'Cannot reach NathColor. Check your connection.'+check;
    if (code==='DEVICE_REQUIRED' && status===403) return 'Enter a valid one-time browser setup code.';
    if (code==='CURRENT_CREDENTIAL_INCORRECT' && status===403) return 'Incorrect current password or PIN.';
    if (code==='TEMPORARY_PASSWORD_EXPIRED' && isSignInRequest(url)) return 'This temporary password expired. Ask your administrator for a new one.';
    if (code==='ACCOUNT_INACTIVE' && isSignInRequest(url)) return 'Your account is inactive. Contact your administrator.';
    if (status===401) return isSignInRequest(url)?'Incorrect Login ID, password or PIN.':'Your session expired. Sign in again.';
    if (status===403) return 'You do not have access to this action.';
    if (status===409 && code==='IMPORT_IN_PROGRESS') return businessErrors[code];
    const reference=supportReference({diagnosticId,serverMessage});
    const fallback=status>=500?'NathColor could not complete this request. Try again or contact your administrator.':'Could not complete this action. Try again.';
    if (status>=500 || Object.hasOwn(businessErrors,code)) return (businessErrors[code]||fallback)+(reference?' Ref: '+reference+'.':'');
    const known = {
        404:'Record not found. Refresh and check the details.',
        409:'This record changed. Refresh and check the latest details.',
        413:'The file is too large. Select a smaller file.',
        429:'Too many requests. Wait a moment and try again.',
    };
    return plainMessage(serverMessage,known[status]||fallback);
}

export async function readPlannerResponse(response, context = {}) {
    const data=await response.json().catch(()=>null);
    if (!data || typeof data!=='object' || Array.isArray(data)) {
        // A gateway or proxy answered in place of NathColor.
        if (response.status>=500) return {ok:false,status:response.status,code:'SERVER_UNREACHABLE',
            error:httpFailureMessage({...context,status:undefined})};
        return {ok:false,status:response.status,code:'INVALID_API_RESPONSE',
            error:'NathColor received an unreadable response. Try again or contact your administrator.'};
    }
    if (response.ok && data.ok!==false) return data;
    const serverMessage=data.error || data.message;
    const error=httpFailureMessage({...context,status:response.status,serverMessage,code:data.code,diagnosticId:data.diagnosticId||data.requestId});
    return {...data,ok:false,status:response.status,error};
}

// A restart, a busy moment or a lost connection passes within seconds: a read tries again by itself. A write never does.
// 429 is left out: the limit lasts up to a minute, so retrying within seconds only adds load.
const TEMPORARY = new Set([408,502,503,504]);
export const RETRY_DELAYS = [600,1800];
export function retryRead(count, error) {
    if (error?.status) return TEMPORARY.has(error.status) && error.code!=='INVALID_API_RESPONSE' && count < RETRY_DELAYS.length;
    return count < 1;
}

// A second click before the first answer arrives joins the running request instead of saving again.
const running = new Map();
export function joinSame(method, url, body, send) {
    if (/^(?:GET|HEAD|OPTIONS)$/i.test(method || 'GET') || (body!=null && typeof body!=='string')) return send();
    const key=[method.toUpperCase(),url,body ?? ''].join(' ');
    if (!running.has(key)) running.set(key,Promise.resolve().then(send).finally(()=>running.delete(key)));
    return running.get(key);
}

export function plannerRequest(url, options = {}) {
    const file=options.headers?.['x-file-name'];
    return file ? sendPlannerRequest(url,options) : joinSame(options.method,url,options.body,()=>sendPlannerRequest(url,options));
}

async function sendPlannerRequest(url, options) {
    let result=await requestOnce(url,options);
    if ((options.method || 'GET')!=='GET') return result;
    for (const delay of RETRY_DELAYS) {
        if (options.signal?.aborted || result.timedOut || !(result.offline || TEMPORARY.has(result.status))) break;
        await new Promise(resolve=>setTimeout(resolve,delay));
        result=await requestOnce(url,options);
    }
    return result;
}

// The newest planner data this tab has saved itself (see the live updates in the planner).
export const ownSave={rev:0};

async function requestOnce(url, options) {
    const method=options.method || 'GET';
    const fileUpload=options.body instanceof Blob || !!options.headers?.['x-file-name'];
    const signal=options.signal || AbortSignal.timeout(fileUpload ? 600000 : 60000);
    try {
        const response=await fetch(url,{credentials:'same-origin',...options,signal});
        ownSave.rev=Math.max(ownSave.rev,Number(response.headers?.get?.('x-planner-rev')) || 0);
        return await readPlannerResponse(response,{url,method});
    } catch (error) {
        return {ok:false,offline:true,timedOut:error?.name==='TimeoutError' || undefined,error:httpFailureMessage({url,method,code:error?.name==='TimeoutError'?'ETIMEDOUT':undefined})};
    }
}
