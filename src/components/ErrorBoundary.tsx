import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error) {
    console.error('Application boundary caught error:', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    let displayDetail = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message) as { error?: string; path?: string };
      if (parsed.error) {
        displayDetail = `${parsed.error}${parsed.path ? ` (${parsed.path})` : ''}`;
      }
    } catch {
      // keep raw message
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9FC] dark:bg-[#0E0A14] p-6">
        <div className="max-w-lg w-full bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-8">
          <h1 className="font-display-serif text-3xl font-bold text-[#3B1D5E] dark:text-[#F5F2F8] mb-3">
            SHAHZAD Salon Pro
          </h1>
          <p className="text-sm text-[#5A4E6E] dark:text-[#B9AFC8] mb-4">
            A database or rendering error interrupted this view. Your salon records remain safe.
          </p>
          <p className="text-xs font-mono bg-[#F8F5FC] dark:bg-[#120C1A] border border-[#E6DFEE] dark:border-[#2E2240] rounded-lg p-3 text-[#7A1D30] dark:text-[#F8A5B5] break-words mb-6">
            {displayDetail}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 text-sm font-medium bg-[#3B1D5E] text-white rounded-lg hover:bg-[#4E2A78] transition-colors"
          >
            Reload Application
          </button>
        </div>
      </div>
    );
  }
}
