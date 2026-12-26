"use client";

import React, { useEffect } from "react";
import { AppErrorFallback } from "@/components/AppErrorFallback";
import { attemptChunkAutoRecovery } from "@/lib/chunkRecovery";

interface BoundaryProps {
  resetKey: string;
  children: React.ReactNode;
}

interface BoundaryState {
  error: (Error & { digest?: string }) | null;
}

class RouteErrorBoundaryInner extends React.Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    // Auto-recover transparently if this was a stale chunk after a local rebuild
    attemptChunkAutoRecovery(error);
  }

  componentDidUpdate(prevProps: BoundaryProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <AppErrorFallback
          error={this.state.error}
          reset={() => this.setState({ error: null })}
        />
      );
    }
    return this.props.children;
  }
}

/**
 * Installs global build-skew chunk auto-recovery listeners and wraps the active route
 * in a calm React ErrorBoundary that resets automatically whenever you navigate away.
 */
export function PageErrorBoundary({
  resetKey,
  children,
}: {
  resetKey: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onWindowError = (event: ErrorEvent) => {
      if (attemptChunkAutoRecovery(event.error || event.message)) {
        event.preventDefault();
      }
    };
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (attemptChunkAutoRecovery(event.reason)) {
        event.preventDefault();
      }
    };
    window.addEventListener("error", onWindowError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    return () => {
      window.removeEventListener("error", onWindowError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
    };
  }, []);

  return <RouteErrorBoundaryInner resetKey={resetKey}>{children}</RouteErrorBoundaryInner>;
}
