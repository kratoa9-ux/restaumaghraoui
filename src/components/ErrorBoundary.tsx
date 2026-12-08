import { Component, type ErrorInfo, type ReactNode } from "react";

type ErrorBoundaryProps = {
  children: ReactNode;
};

type ErrorBoundaryState = {
  hasError: boolean;
  message: string;
};

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || "An unexpected application error occurred.",
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error("Application ErrorBoundary caught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      let displayMessage = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        if (parsed && typeof parsed.error === "string") {
          displayMessage = `${parsed.error}${parsed.path ? ` (${parsed.operationType ?? "op"} on ${parsed.path})` : ""}`;
        }
      } catch {
        // non-JSON error message
      }

      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-black px-6 py-12 text-white antialiased">
          <div className="w-full max-w-lg rounded-3xl border border-[#FFB800]/30 bg-zinc-950 p-8 shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-[0.25em] text-[#FFB800]">
              Application Recovery
            </div>
            <h1 className="mt-3 text-2xl font-black uppercase tracking-wide">
              Something Went Wrong
            </h1>
            <p className="mt-3 break-words rounded-xl border border-white/10 bg-black/60 p-3.5 font-mono text-xs text-red-300">
              {displayMessage}
            </p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => window.location.assign("/")}
                className="rounded-full bg-[#FFB800] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-black transition hover:bg-white"
              >
                Return Home
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white/80 hover:border-white/30"
              >
                Reload
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
