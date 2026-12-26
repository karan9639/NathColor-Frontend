import axios from 'axios';
import { session } from '@/services/auth/session';
import { config } from '@/config/env';
import { httpFailureMessage, isAuthRequest, joinSame, plainMessage } from './http-errors.js';

export class ApiError extends Error {
    status;
    code;
    details;
    constructor(message, status, code, details, requestId) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.code = code;
        this.details = Array.isArray(details) ? details : [];
        this.requestId = requestId;
    }
}

const { apiBaseUrl, legacyApiBaseUrl, timeoutMs } = config;


const send = axios.getAdapter(axios.defaults.adapter);
const adapter = async (cfg) => ({ ...await joinSame(cfg.method, (cfg.baseURL || '') + cfg.url + JSON.stringify(cfg.params || ''), cfg.data, () => send(cfg)) });

function makeClient(baseURL) {
    const client = axios.create({
        baseURL: baseURL,
        timeout: timeoutMs,
        withCredentials: true,
        adapter,
        headers: { 'Content-Type': 'application/json' },
    });

    client.interceptors.request.use((cfg) => {
        if (cfg.data instanceof FormData) cfg.headers.delete('Content-Type');
        // Complete snapshots are single transactions. Never automatically replay a timed-out write.
        if (cfg.method === 'post' && ['/u2greige/create-stock','/u3greige/create-stock','/yarn/create-yarnstock','/insertJobCards'].includes(cfg.url))
            cfg.timeout = Math.max(cfg.timeout, 600000);
        return cfg;
    });
    client.interceptors.response.use((res) => {
        const contentType = String(res.headers?.['content-type'] || '');
        const body = res.data;
        if (/text\/html/i.test(contentType) ||
            (typeof body === 'string' && /^\s*<!doctype html|^\s*<html[\s>]/i.test(body))) {
            throw new ApiError(
                'NathColor received an unreadable response. Try again or contact your administrator.',
                502,
                'INVALID_API_RESPONSE',
            );
        }
        return res;
    }, async (error) => {
        if (axios.isCancel(error)) throw error;
        const status = error.response?.status;
        const url = error.config?.url ?? '';
        // Expired access token: renew it once from the httpOnly refresh cookie, then repeat the request.
        if (status === 401 && error.config && !error.config.__retried && !NO_REFRESH.test(url)) {
            if (await refreshSessionOnce()) return client.request({ ...error.config, __retried: true });
        }
        // Never treat a failed login as an expired authenticated session.
        if (status === 401 && !isAuthRequest(url) && onUnauthorized && session.getUsername()) onUnauthorized();
        const data = error.response?.data;
        const serverMessage = data?.message ?? data?.error ?? data?.detail;
        const message = httpFailureMessage({status, url, method:error.config?.method, serverMessage,
            code:data?.code || error.code, diagnosticId:data?.diagnosticId || data?.requestId});
        return Promise.reject(new ApiError(message, status, data?.code || error.code, data?.errors, data?.requestId));
    });
    return client;
}

const NO_REFRESH = /\/user\/(?:login|logout|refresh)(?:[/?#]|$)/;
let refreshing = null;
/** One refresh at a time for every request that failed with 401 meanwhile. */
function refreshSessionOnce() {
    refreshing ??= axios.post(`${apiBaseUrl}/user/refresh`, {}, { withCredentials: true, timeout: timeoutMs })
        .then(() => true, () => false)
        .finally(() => { setTimeout(() => { refreshing = null; }, 1000); });
    return refreshing;
}

let onUnauthorized = null;
export function setUnauthorizedHandler(handler) {
    onUnauthorized = handler;
}

// Confirmed Nathcolor Express routes: /user, /dyeing and /yarn.
export const http = makeClient(apiBaseUrl);
export const plannerHttp = makeClient('/api');
// Routes carried over from the previous frontend have a different backend
// contract. They can point to a separate legacy service without hijacking
// authentication or the verified dyeing/yarn API paths.
export const legacyHttp = legacyApiBaseUrl && legacyApiBaseUrl !== apiBaseUrl
    ? makeClient(legacyApiBaseUrl) : http;

export function errorMessage(error) {
    return plainMessage(error?.message, 'Could not complete this action. Try again.');
}
