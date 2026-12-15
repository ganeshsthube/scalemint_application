import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { error: Error | null };

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ScaleMint page failed to render', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="grid min-h-[60vh] place-items-center bg-gray-50 px-6 py-12">
          <section role="alert" className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-7 text-center shadow-sm">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-amber-50 text-lg font-semibold text-amber-700">!</div>
            <h1 className="mt-4 text-lg font-semibold text-gray-900">This page couldn’t load</h1>
            <p className="mt-2 text-sm leading-6 text-gray-500">Refresh the page to try again. If the problem continues, contact your ScaleMint admin.</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-5 rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800">Refresh page</button>
            {import.meta.env.DEV && <details className="mt-4 text-left text-xs text-gray-500"><summary className="cursor-pointer">Error details</summary><pre className="mt-2 whitespace-pre-wrap break-words">{this.state.error.message}</pre></details>}
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
