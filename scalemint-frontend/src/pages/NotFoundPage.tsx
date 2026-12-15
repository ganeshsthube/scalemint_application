import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function NotFoundPage() {
  const { user } = useAuth();

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Page not found | ScaleMint Media';
    return () => {
      document.title = previousTitle;
    };
  }, []);

  return (
    <div className="flex min-h-svh flex-col bg-[#101c29] text-[#f3f8f5]">
      <header className="border-b border-white/15">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <Link to="/" className="text-lg font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#a3edcf]">
            ScaleMint <span className="font-medium text-[#a3edcf]">Media</span>
          </Link>
        </div>
      </header>

      <main className="relative isolate flex flex-1 items-center overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_85%_30%,#24554d_0%,transparent_57%)]"
        />
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1fr_auto]">
          <div className="max-w-2xl">
            <p className="mb-4 text-sm font-semibold tracking-[0.15em] text-[#a3edcf] uppercase lg:sr-only">Error 404</p>
            <h1 className="text-4xl leading-none font-bold tracking-[-0.05em] sm:text-6xl lg:text-7xl">
              Page not found
            </h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-[#c3d3d6] sm:text-lg">
              This page may have moved, or the address may be incorrect.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/" className="inline-flex min-h-11 items-center justify-center rounded-md bg-[#a3edcf] px-4 py-2 font-semibold text-[#101c29] hover:bg-[#c6f7e3] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#a3edcf]">
                Back to homepage
              </Link>
              {user && (
                <Link to="/workspaces" className="inline-flex min-h-11 items-center justify-center rounded-md border border-white/30 px-4 py-2 font-semibold hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#a3edcf]">
                  Back to workspaces
                </Link>
              )}
            </div>
          </div>
          <div aria-hidden="true" className="hidden rounded-2xl border border-[#a3edcf]/25 bg-[#162934] px-10 py-7 text-[clamp(7rem,16vw,13rem)] leading-none font-bold tracking-[-0.1em] text-[#a3edcf]/85 lg:block">
            404
          </div>
        </div>
      </main>
    </div>
  );
}
