import { Component } from 'react';
import { isLoadError } from '@/utils/lazy-page';
import { ErrorState } from './panel';

const reasonOf = error => isLoadError(error) ? 'A file of this screen could not be loaded. The application was probably updated while it was open.' : String(error?.message || error || '').slice(0, 200);

export class ErrorBoundary extends Component {
    state = { error: null };
    static getDerivedStateFromError(error) { return { error: error || new Error('Unknown error') }; }
    render() {
        const { error } = this.state;
        if (!error) return this.props.children;
        return <div className="mx-auto w-full max-w-xl p-4"><ErrorState message={'This page could not be displayed. Reload to try again. Reason: ' + reasonOf(error)} onRetry={() => window.location.reload()} /></div>;
    }
}

/** One section of a page. When it fails, the other sections stay and this one says why. `children` may be a function, so that
 *  reading the data of the section is inside the boundary too. New data (`data`) tries again. */
export class Section extends Component {
    state = { error: null, data: this.props.data };
    static getDerivedStateFromError(error) { return { error: error || new Error('Unknown error') }; }
    static getDerivedStateFromProps(props, state) { return props.data === state.data ? null : { data: props.data, error: null }; }
    render() {
        const { error } = this.state, { name, children, fallback } = this.props;
        if (!error) return <Content>{children}</Content>;
        return <div role="alert" className="rounded-xl border border-border bg-surface p-4 text-sm"><strong>{name} could not be shown.</strong> <span className="text-muted-foreground">{reasonOf(error)}</span>{' '}
            <button type="button" className="font-medium text-primary underline" onClick={() => isLoadError(error) ? window.location.reload() : this.setState({ error: null })}>{isLoadError(error) ? 'Reload' : 'Try again'}</button>{fallback}</div>;
    }
}
const Content = ({ children }) => typeof children === 'function' ? children() : children;
