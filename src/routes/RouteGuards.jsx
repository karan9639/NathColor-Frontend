import { Suspense } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { findNavItem, firstPage, opens } from '@/constants/navigation';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/panel';

export function RequireAuth({ children }) {
    const { isAuthenticated, ready, verifyError, retrySession, user } = useAuth();
    const location = useLocation();
    const accountSettings = location.pathname === '/account/password';
    const requestedPath = location.pathname + location.search + location.hash;
    const from = accountSettings ? location.state?.from || requestedPath : requestedPath;
    if (!ready && verifyError) return <main className="mx-auto flex h-dvh w-full max-w-xl items-center p-4"><ErrorState message={`${verifyError} You are still signed in.`} onRetry={retrySession}/></main>;
    if (!ready) return <LoadingState />;
    if (!isAuthenticated)
        return <Navigate to="/login" replace state={{ from }}/>;
    if (user?.mustChangePassword && !accountSettings) {
        return <Navigate to="/account/password" replace state={{ from }} />;
    }
    return children;
}
export function Guard({ children }) {
    const { can, user } = useAuth();
    const location = useLocation();
    const item = findNavItem(location.pathname);
    if ((item && !can(item)) || !opens(location.pathname, user)) {
        // An account without the dashboard starts at the first page of its roles.
        const start = location.pathname === '/' && firstPage(user);
        if (start) return <Navigate to={start} replace/>;
        return <EmptyState title="Access restricted" description="Your account does not have permission to open this module. Contact your administrator if you need access."/>;
    }
    return <Suspense fallback={<LoadingState />}>{children}</Suspense>;
}
