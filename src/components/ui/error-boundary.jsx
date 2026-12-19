import { Component } from 'react';
import { ErrorState } from './panel';

export class ErrorBoundary extends Component {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    render() {
        if (this.state.failed) {
            return <div className="mx-auto w-full max-w-xl p-4"><ErrorState message="This page could not be displayed. Reload to try again." onRetry={() => window.location.reload()} /></div>;
        }
        return this.props.children;
    }
}
