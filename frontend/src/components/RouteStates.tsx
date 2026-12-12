import { Component, type ErrorInfo, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { captureClientException } from "../lib/telemetry";

export function NotFound() {
  return (
    <section className="route-state">
      <h1>Page not found</h1>
      <p>The page may have moved or the address may be incorrect.</p>
      <Link to="/">Return to overview</Link>
    </section>
  );
}

export function LoadingSkeleton() {
  return (
    <div className="route-state" role="status">
      <span className="sr-only">Loading page</span>
      <div className="route-skeleton" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

export class RouteErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    captureClientException(error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="route-state" role="alert">
        <h1>Something went wrong</h1>
        <p>Reload the page to try again.</p>
        <button
          className="signature-button is-secondary"
          type="button"
          onClick={() => window.location.reload()}
        >
          Reload page
        </button>
      </section>
    );
  }
}
