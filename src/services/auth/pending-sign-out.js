import axios from 'axios';
import { config } from '@/config/env';
import { session } from './session';

// Somebody signed out while NathColor could not be reached. This browser is signed out at once; the server is told as soon as
// it answers, because only it can remove the sign-in cookies. A later sign-in replaces them, so nothing is sent after one.
const KEY = 'nc.sign_out_pending', AGAIN = 10_000;
let timer, running = null;
const waiting = () => localStorage.getItem(KEY) === '1';

function tell() {
    running ??= axios.post(`${config.apiBaseUrl}/user/logout`, {}, { withCredentials: true, timeout: 15_000 })
        .then(() => true, (error) => error.response?.status === 401)
        .then((done) => { if (done) localStorage.removeItem(KEY); })
        .finally(() => { running = null; });
    return running;
}
export async function finishSignOut() {
    clearTimeout(timer);
    if (!waiting()) return;
    if (session.getUsername()) { localStorage.removeItem(KEY); return; } // signed in again meanwhile, here or in another tab
    await tell();
    if (waiting()) timer = setTimeout(finishSignOut, AGAIN);
}
export function signOutLater() {
    localStorage.setItem(KEY, '1');
    timer = setTimeout(finishSignOut, AGAIN);
}
/** Before a new sign-in: a late sign-out must not end the new session. */
export async function beforeSignIn() {
    clearTimeout(timer);
    await running;
    localStorage.removeItem(KEY);
}
