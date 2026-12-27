import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  hasError: boolean;
  message: string;
}

/**
 * Prevents silent blank white screens by displaying a clear recovery screen
 * whenever an unexpected runtime error occurs.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected application error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('SHG App runtime error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[#F6F4EE] p-5 text-[#17211D]">
          <div className="w-full max-w-[380px] space-y-4 rounded-3xl border border-[#E2DDD2] bg-white p-6 text-center shadow-lg">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0F6B4F] text-2xl font-bold text-white">
              ₹
            </div>
            <h1 className="text-lg font-bold">SHG App encountered an error</h1>
            <p className="break-words rounded-xl bg-[#FEE2E2] px-3 py-2 text-xs font-medium text-[#B42318]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[48px] w-full rounded-2xl bg-[#0F6B4F] px-4 text-sm font-bold text-white"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

