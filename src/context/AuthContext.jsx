import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { signedIn, signedOut, logoutFailed, logoutStarted } from '@/state/store';
import { useQueryClient } from '@tanstack/react-query';
import { errorMessage, http, setUnauthorizedHandler } from '@/services/http/client';
import { loginUser, logoutUser } from '@/services/auth/auth.service';
import { session } from '@/services/auth/session';
import { beforeSignIn, finishSignOut, signOutLater } from '@/services/auth/pending-sign-out';
import { dropPlannerSession } from '@/services/planner-session';
import { forgetEntries } from '@/hooks/use-entry-state';
import { canAccess } from '@/constants/permissions';
import { isSuccessfulLoginResponse, userFromLoginResponse } from '@/services/auth/identity';
import { authenticatedUserFromMe, sessionCookieHelp } from '@/services/auth/session-verification';
import { normalizeLoginId } from '@login-id';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const queryClient = useQueryClient();
    const dispatch = useDispatch();
    const { username, user, isLoggingOut } = useSelector((state) => state.auth);
    const [ready, setReady] = useState(false);
    const [verifyError, setVerifyError] = useState('');
    const signOutRequest = useRef(null);

    const clearSession = useCallback(() => {
        forgetEntries();
        dropPlannerSession();
        session.clear();
        queryClient.clear();
        dispatch(signedOut());
        setVerifyError('');
        setReady(true);
    }, [queryClient, dispatch]);

    const logout = useCallback(() => {
        if (signOutRequest.current) return signOutRequest.current;
        dispatch(logoutStarted());
        const request = logoutUser()
            .catch((error) => {
                if (error?.status === 401) return undefined; // The API already rejected this session.
                if (error?.status && error.status < 500) { dispatch(logoutFailed()); throw error; }
                return { later: true }; // Not reachable: this browser signs out now, the server is told later.
            })
            .then((answer) => { clearSession(); if (answer?.later) signOutLater(); })
            .finally(() => { signOutRequest.current = null; });
        signOutRequest.current = request;
        return request;
    }, [clearSession, dispatch]);

    // Only a rejected session signs the user out. A server or network failure keeps the session and offers a retry.
    const verify = useCallback(async () => {
        if (!session.getUsername()) { setReady(true); return; }
        setVerifyError('');
        try {
            const { data } = await http.get('/user/me');
            const account = authenticatedUserFromMe(data);
            if (session.getUser()?.id !== account.id) queryClient.clear();
            session.save(account);
            dispatch(signedIn({ username: account.username, user: account }));
            setReady(true);
        } catch (error) {
            if (error?.status === 401 || error?.status === 403) clearSession();
            else setVerifyError(errorMessage(error));
        }
    }, [dispatch, queryClient, clearSession]);
    useEffect(() => { void verify(); }, [verify]);
    useEffect(() => {
        void finishSignOut();
        window.addEventListener('online', finishSignOut);
        return () => window.removeEventListener('online', finishSignOut);
    }, []);
    useEffect(() => {
        const syncBrowserSession = event => {
            if (event.key !== 'nc.user' || session.getUser()?.id === user?.id) return;
            queryClient.clear();
            setReady(false);
            dispatch(signedOut());
            void verify();
        };
        window.addEventListener('storage',syncBrowserSession);
        return () => window.removeEventListener('storage',syncBrowserSession);
    }, [user?.id, queryClient, dispatch, verify]);
    useEffect(() => {
        if (!verifyError) return undefined;
        const retry = () => void verify();
        const timer = setTimeout(retry, 15000);
        window.addEventListener('online', retry);
        return () => { clearTimeout(timer); window.removeEventListener('online', retry); };
    }, [verifyError, verify]);

    useEffect(() => {
        localStorage.removeItem('nc.device_uuid');
        localStorage.removeItem('nc.remember_email');
        localStorage.removeItem('nc.jwt_token');
        setUnauthorizedHandler(clearSession);
        return () => setUnauthorizedHandler(null);
    }, [clearSession]);

    const login = useCallback(async (loginId, password, remember, deviceCode) => {
        dropPlannerSession();
        await beforeSignIn();
        const { data: response } = await loginUser({ loginId: normalizeLoginId(loginId), password, deviceCode });
        const isSuccess = isSuccessfulLoginResponse(response);
        if (!isSuccess) {
            throw new Error(response?.message ?? 'Incorrect Login ID or password.');
        }

        // Successful credentials do not prove that the browser can send the cookie.
        // Verify the first-party session before navigating to the dashboard.
        let account;
        try {
            const { data: meResponse } = await http.get('/user/me');
            account = authenticatedUserFromMe(meResponse);
            if (account.id !== userFromLoginResponse(response).id) throw new Error('The browser session changed. Sign in again.');
        } catch (error) {
            session.clear();
            throw new Error(sessionCookieHelp(error) || error.message || 'Unable to verify login session.');
        }
        session.save(account);
        session.setRememberedLoginId(remember ? account.loginId : null);
        queryClient.clear(); // Clear any data from the previously logged-in account.
        dispatch(signedIn({ username: account.username, user: account }));
        setVerifyError('');
        setReady(true);
    }, [dispatch, queryClient]);

    const value = useMemo(() => ({
        username,
        user,
        role: user?.role ?? '',
        isAdmin: canAccess({allowedRoles:['admin']}, user) && !!user,
        isLoggingOut,
        ready,
        verifyError,
        retrySession: verify,
        isAuthenticated: Boolean(user?.id) && ready,
        login,
        logout,
        clearSession,
        can: (item) => canAccess(item, user),
    }), [username, user, ready, verifyError, verify, isLoggingOut, login, logout, clearSession]);

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

