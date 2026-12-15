import React from 'react';
import { ArrowLeft, Compass } from 'lucide-react';
import { Seo } from './Seo.tsx';

interface NotFoundPageProps {
  pathname: string;
  onGoHome: () => void;
}

export const NotFoundPage: React.FC<NotFoundPageProps> = ({ pathname, onGoHome }) => {
  const handleHomeClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    event.preventDefault();
    onGoHome();
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center px-4 py-16">
      <Seo
        title="Page Not Found | Dhanexa Technologies"
        description="The page you requested could not be found on Dhanexa Technologies."
        path={pathname}
        noindex
      />
      <main className="max-w-lg w-full text-center space-y-6 rounded-2xl border border-slate-800 bg-slate-900/70 p-8 sm:p-10 shadow-2xl">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
          <Compass className="w-7 h-7" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Error 404
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            Page Not Found
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            The address <span className="font-mono text-slate-200">{pathname}</span> does not
            match any page on Dhanexa Technologies.
          </p>
        </div>
        <div className="pt-2">
          <a
            href="/"
            onClick={handleHomeClick}
            data-testid="not-found-home-link"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Home</span>
          </a>
        </div>
      </main>
    </div>
  );
};
