import { TranslatedText as GreenChargeTranslatedText } from '../../i18n/TranslatedText';

import { Component } from 'react';

import type {
  ErrorInfo,
  ReactNode,
} from 'react';

import {
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';

// ============================================
// GREENCHARGE UK
// Reusable Error Boundary
// ============================================

interface ErrorBoundaryProps {
  children: ReactNode;
  sectionName?: string;
  onRetry?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

// ============================================
// ERROR BOUNDARY COMPONENT
// ============================================

export default class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = {
    hasError: false,
  };

  // ==========================================
  // CAPTURE RENDERING ERRORS
  // ==========================================

  public static getDerivedStateFromError():
    ErrorBoundaryState {
    return {
      hasError: true,
    };
  }

  public componentDidCatch(
    error: Error,
    errorInfo: ErrorInfo,
  ): void {
    if (import.meta.env.DEV) {
      console.error(
        '[GreenChargeUK] Component error:',
        {
          section:
            this.props.sectionName ??
            'Application',

          message: error.message,

          componentStack:
            errorInfo.componentStack,
        },
      );
    }
  }

  // ==========================================
  // RECOVERY ACTIONS
  // ==========================================

  private handleRetry = (): void => {
    this.props.onRetry?.();

    this.setState({
      hasError: false,
    });
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  // ==========================================
  // FALLBACK INTERFACE
  // ==========================================

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const sectionName =
      this.props.sectionName ??
      'This section';

    return (
      <section
        className="app-card flex flex-col items-center justify-center gap-5 p-8 text-center"
        role="alert"
        style={{
          minHeight: '16rem',
        }}
      >
        <div className="rounded-full bg-surface-secondary p-4">
          <AlertTriangle
            size={38}
            style={{
              color: 'var(--color-warning)',
            }}
            aria-hidden="true"
          />
        </div>

        <div className="max-w-lg">
          <h2 className="text-xl font-bold"><GreenChargeTranslatedText text={"Something went wrong"} fallback={"Something went wrong"} /></h2>

          <p className="text-muted mt-3">
            {sectionName}<GreenChargeTranslatedText text={"could not be displayed. An unexpected error occurred while loading this part of the application."} fallback={" could not be displayed. An unexpected error occurred while loading this part of the application."} /></p>

          <p className="text-muted mt-2"><GreenChargeTranslatedText text={"Try loading this section again. If the problem continues, reload the application."} fallback={"Try loading this section again. If the problem continues, reload the application."} /></p>
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            className="app-button app-button-primary"
            onClick={this.handleRetry}
          >
            <RefreshCw
              size={18}
              aria-hidden="true"
            /><GreenChargeTranslatedText text={"Try again"} fallback={"Try again"} /></button>

          <button
            type="button"
            className="app-button"
            onClick={this.handleReload}
          ><GreenChargeTranslatedText text={"Reload application"} fallback={"Reload application"} /></button>
        </div>

        <p className="text-muted text-sm">
          GreenChargeUK
        </p>
      </section>
    );
  }
}
