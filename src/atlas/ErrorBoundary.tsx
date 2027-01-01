import { Component, type ReactNode } from 'react';

/** Last-resort safety net: a crash shows a reload message instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error('Atlas crashed:', error);
    // While a new version goes online, a file can be missing for a few seconds: try again once, by itself.
    // (A page that was already reloaded does not do it again, so this can never loop.)
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (nav && nav.type !== 'reload' && performance.now() < 30_000) setTimeout(() => location.reload(), 4000);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="atlas-root">
        <div className="atlas-status" role="alert">
          <h2>Something went wrong</h2>
          <p>Sorry — the atlas hit an unexpected error. Reloading usually fixes it.</p>
          <button className="atlas-btn-primary" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      </div>
    );
  }
}
