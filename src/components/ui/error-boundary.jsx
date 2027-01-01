import { Component } from 'react';
import { isLoadError, loadText } from '@/utils/lazy-page';
import { ErrorState } from './panel';

const reasonOf = error => isLoadError(error) ? loadText(error) : String(error?.message || error || '').slice(0, 200);

/** The last net under a page. Try again draws the page again; when it fails again at once, the whole application is loaded. */
export class ErrorBoundary extends Component {
    state = { error: null };
    retried = 0;
    retry = () => {
        if (Date.now() - this.retried < 10_000) { window.location.reload(); return; }
        this.retried = Date.now();
        this.setState({ error: null });
    };
    static getDerivedStateFromError(error) { return { error: error || new Error('Unknown error') }; }
    render() {
        const { error } = this.state;
        if (!error) return this.props.children;
        return <div className="mx-auto w-full max-w-xl p-4"><ErrorState message={'This page could not be displayed. Reason: ' + reasonOf(error)} onRetry={this.retry} /></div>;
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
            <button type="button" className="font-medium text-primary underline" onClick={() => this.setState({ error: null })}>Try again</button>{fallback}</div>;
    }
}
const Content = ({ children }) => typeof children === 'function' ? children() : children;
