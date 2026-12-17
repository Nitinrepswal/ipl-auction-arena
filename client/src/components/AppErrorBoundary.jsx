import { Component } from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';

export class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error in IPL Auction Arena.',
    };
  }

  handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  handleGoHome = () => {
    this.setState({ hasError: false, message: '' });
    if (typeof window !== 'undefined') {
      const base = import.meta.env.BASE_URL || '/';
      window.location.href = base;
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050811] px-4 text-slate-100">
        <div className="w-full max-w-lg rounded-2xl border border-amber-400/30 bg-[#0A1124]/95 p-8 shadow-2xl">
          <div className="flex items-center gap-3 text-amber-300">
            <AlertTriangle className="h-6 w-6 shrink-0" />
            <h1 className="font-display text-2xl font-extrabold uppercase tracking-wide">
              Arena Recovery Mode
            </h1>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            Something went wrong while rendering the current screen. Your saved auction sessions on
            this device remain intact.
          </p>
          {this.state.message && (
            <p className="mt-3 rounded-lg border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-rose-300 break-words">
              {this.state.message}
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-300"
            >
              <RotateCcw className="h-4 w-4" />
              Reload Arena
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              <Home className="h-4 w-4" />
              Main Menu
            </button>
          </div>
        </div>
      </div>
    );
  }
}
