import { Component, type ErrorInfo, type ReactNode } from 'react';
import { versionLine } from '../lib/version';

/** If rendering ever fails, show the error in full instead of a blank screen (CLAUDE.md rule 6). */
export class ErrorBoundary extends Component<{ children: ReactNode; onReset?: () => void }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="app">
        <div className="center-screen" role="alert">
          <h1 className="brand">Something broke</h1>
          <p>The screen hit an error. Your saved and waiting edits are safe on this device.</p>
          <p className="error-text">
            {error.name}: {error.message}
          </p>
          <button type="button" className="btn btn-primary press" onClick={() => window.location.reload()}>
            Reload
          </button>
          {this.props.onReset && (
            <button type="button" className="btn press" onClick={this.props.onReset}>
              Sign out and start again
            </button>
          )}
          <p className="footer">{versionLine()}</p>
        </div>
      </div>
    );
  }
}
