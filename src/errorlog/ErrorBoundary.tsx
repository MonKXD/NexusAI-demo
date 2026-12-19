import { Component, type ErrorInfo, type ReactNode } from 'react';
import { record } from './log';

/** If a screen crashes, say so plainly, keep the problem in the log, and offer a reload. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) { record('screen', error.message, error.stack || info.componentStack || undefined); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert">
        <section className="card">
          <h1>Something went wrong</h1>
          <p>This screen stopped working. Your data is safe. The problem was written to the private problem report on this device (More &gt; Problem report).</p>
          <button type="button" className="btn" onClick={() => window.location.reload()}>Reload the app</button>
        </section>
      </div>
    );
  }
}
