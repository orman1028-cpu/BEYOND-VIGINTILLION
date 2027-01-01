import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Copy, RotateCcw, TriangleAlert } from 'lucide-react';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  copied: boolean;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    copied: false,
  };

  static getDerivedStateFromError(error: Error): Partial<AppErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Beyond Vigintillion runtime error:', error, info.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleCopyError = async () => {
    try {
      await navigator.clipboard.writeText(this.state.errorMessage);
      this.setState({ copied: true });
    } catch {
      this.setState({ copied: false });
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="min-h-screen w-full bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-6"
      >
        <div className="hud-panel hud-brackets w-full max-w-lg border-[var(--led-critical-border)] p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            <TriangleAlert className="w-5 h-5 text-[var(--led-critical)] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h1
                className="text-xl font-semibold text-[var(--accent-gold-soft)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Interface Recovery Required
              </h1>
              <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                An unexpected error interrupted rendering. Your locally saved empire checkpoint remains stored in this browser.
              </p>
            </div>
          </div>

          <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 font-mono text-[11px] text-[var(--led-critical)] break-words">
            {this.state.errorMessage}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex min-h-[40px] items-center gap-2 bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[#000000] hover:bg-[var(--accent-gold-bright)] cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reload Application</span>
            </button>
            <button
              type="button"
              onClick={this.handleCopyError}
              className="inline-flex min-h-[40px] items-center gap-2 border border-[var(--border-default)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{this.state.copied ? 'Diagnostic Copied' : 'Copy Error Details'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}

interface WidgetErrorBoundaryProps {
  children: ReactNode;
  label?: string;
  resetKey?: string | number;
}

interface WidgetErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Isolated per-module / per-widget error boundary so one failing view or chart
 * never crashes the entire application shell.
 */
export class WidgetErrorBoundary extends Component<WidgetErrorBoundaryProps, WidgetErrorBoundaryState> {
  state: WidgetErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): WidgetErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Module failed to render.',
    };
  }

  componentDidUpdate(prevProps: WidgetErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`Widget error [${this.props.label ?? 'Module'}]:`, error, info.componentStack);
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <section
        role="alert"
        className="hud-panel border-[var(--led-critical-border)] p-5 sm:p-6 space-y-3"
      >
        <div className="flex items-start gap-3">
          <TriangleAlert className="h-4 w-4 shrink-0 mt-0.5 text-[var(--led-critical)]" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">
              {this.props.label ?? 'This module'} encountered an error
            </h2>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              The rest of your workspace remains active and your saved progress is untouched.
            </p>
            <div className="mt-2 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-[11px] text-[var(--led-critical)] break-words">
              {this.state.errorMessage}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={this.handleRetry}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 border border-[var(--border-gold)] bg-[var(--accent-gold)]/[0.08] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-gold-soft)] hover:bg-[var(--accent-gold)]/[0.16] transition-colors"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Retry module</span>
        </button>
      </section>
    );
  }
}
