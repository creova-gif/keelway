import React from "react";
import { recordDiagnostic, exportDiagnostics, sanitizeDiagnosticText } from "@/lib/diagnostics";

export interface ViewErrorBoundaryProps {
  /** Human-readable boundary label, e.g. "Marketplace view" or "App shell". */
  boundaryName: string;
  /** Route-level recovery — navigates to a safe view (usually the IDE). */
  onRecoverNavigation?: () => void;
  /** When this key changes the boundary resets and retries its children. */
  resetKey?: string | number;
  /** Custom fallback UI (e.g. ShellErrorFallback for the outer boundary). */
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

interface BoundaryState {
  error: Error | null;
  retryNonce: number;
  appliedResetKey?: string | number;
}

/** Error boundary with safe-recovery actions. A render crash inside a view
 *  leaves the shell, rail navigation and unrelated views functional. The
 *  captured error is recorded into the local diagnostics buffer — sanitized,
 *  no external send. */
export class ViewErrorBoundary extends React.Component<ViewErrorBoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null, retryNonce: 0, appliedResetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<BoundaryState> {
    return { error };
  }

  static getDerivedStateFromProps(
    props: ViewErrorBoundaryProps,
    state: BoundaryState,
  ): Partial<BoundaryState> | null {
    if (state.error !== null && props.resetKey !== state.appliedResetKey) {
      return { error: null, appliedResetKey: props.resetKey };
    }
    if (props.resetKey !== state.appliedResetKey) {
      return { appliedResetKey: props.resetKey };
    }
    return null;
  }

  componentDidCatch(error: Error): void {
    recordDiagnostic("render-error", this.props.boundaryName, error);
  }

  private retry = (): void => {
    this.setState((s) => ({ error: null, retryNonce: s.retryNonce + 1 }));
  };

  private copyDiagnostics = (): void => {
    const text = exportDiagnostics();
    try {
      void navigator.clipboard?.writeText(text);
    } catch {
      /* clipboard unavailable — diagnostics remain readable in the panel */
    }
  };

  render(): React.ReactNode {
    const { error, retryNonce } = this.state;
    if (error === null) {
      return <React.Fragment key={retryNonce}>{this.props.children}</React.Fragment>;
    }
    if (this.props.fallback !== undefined) {
      return this.props.fallback;
    }
    const sanitized = sanitizeDiagnosticText(error.message || "Unknown rendering error", 240);
    return (
      <div
        role="alert"
        aria-label={`${this.props.boundaryName} failed to render`}
        className="flex h-full flex-col items-center justify-center gap-3 px-6 py-10 text-center"
      >
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-fg-muted">
          {this.props.boundaryName}
        </p>
        <p className="text-sm font-medium text-fg">This view hit a rendering error</p>
        <p className="max-w-md text-xs text-fg-muted">
          The rest of the app is unaffected — you can retry the view, return to the workspace, or keep
          working elsewhere. The error was recorded to local diagnostics only.
        </p>
        <p className="max-w-md rounded-sm border border-border bg-surface px-3 py-2 font-mono text-[11px] text-fg-muted">
          {sanitized}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={this.retry}
            className="rounded-sm border border-border-control bg-surface-elevated px-3 py-1.5 text-xs font-semibold text-fg hover:border-fg-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
          >
            Retry view
          </button>
          {this.props.onRecoverNavigation ? (
            <button
              type="button"
              onClick={this.props.onRecoverNavigation}
              className="rounded-sm border border-border-control bg-surface px-3 py-1.5 text-xs font-medium text-fg-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
            >
              Return to Workspace
            </button>
          ) : null}
          <button
            type="button"
            onClick={this.copyDiagnostics}
            className="rounded-sm border border-transparent px-3 py-1.5 text-xs font-medium text-fg-muted hover:text-fg-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
          >
            Copy diagnostics
          </button>
        </div>
      </div>
    );
  }
}

/** Full-shell fallback for catastrophic failures outside the view area. */
export function ShellErrorFallback({ boundaryName }: { boundaryName: string }): React.JSX.Element {
  return (
    <div
      role="alert"
      className="flex h-screen w-full flex-col items-center justify-center gap-3 bg-canvas px-6 text-center text-fg"
    >
      <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-fg-muted">
        {boundaryName}
      </p>
      <p className="text-sm font-medium">The application shell hit an unrecoverable error</p>
      <p className="max-w-md text-xs text-fg-muted">
        Reload to restore the workspace. Running agent executions are unaffected — they continue in
        the runtime and their state is re-fetched on launch.
      </p>
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-sm border border-border-control bg-surface-elevated px-3 py-1.5 text-xs font-semibold text-fg hover:border-fg-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
        >
          Reload app
        </button>
      </div>
    </div>
  );
}
