import React from 'react';
import { CASE_STUDIES } from '../data/portfolioData.ts';
import { CaseStudy } from '../types/index.ts';
import { ArrowRight, MapPin } from 'lucide-react';
import { toSafeMediaUrl } from '../utils/securityUtils.ts';

interface PortfolioSectionProps {
  studies?: CaseStudy[];
  onRequestCaseConsultation: (study: CaseStudy) => void;
}

export const PortfolioSection: React.FC<PortfolioSectionProps> = ({
  studies,
  onRequestCaseConsultation,
}) => {
  const sourceStudies = (studies && studies.length > 0 ? studies : CASE_STUDIES).filter(
    (c) => c.published !== false && !c.deletedAt
  );

  return (
    <section id="portfolio" className="py-20 bg-slate-950 border-t border-slate-800 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="max-w-3xl">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-2">
            <span>Client Impact & Deployments</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>Verifiable Results</span>
          </div>

          <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Selected Case Studies & Regional Transformations
          </h2>

          <p className="mt-3 text-slate-300 text-base leading-relaxed font-normal">
            See how higher education campuses, state distributors, and high-growth brands across Eastern India achieve operational excellence with Dhanexa engineering.
          </p>
        </div>

        {/* Case Studies Grid */}
        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-8" data-testid="portfolio-grid">
          {sourceStudies.map((study, idx) => {
            const palette = [
              {
                corner: 'border-emerald-500/60 group-hover:border-emerald-400',
                topLine: 'from-transparent via-emerald-400 to-transparent',
                sheen: 'from-emerald-500/[0.07] via-transparent to-transparent',
                ring: 'hover:border-emerald-500/45',
                ctaHover: 'hover:border-emerald-500/60 hover:bg-emerald-500 hover:text-slate-950',
              },
              {
                corner: 'border-indigo-500/60 group-hover:border-indigo-400',
                topLine: 'from-transparent via-indigo-400 to-transparent',
                sheen: 'from-indigo-500/[0.07] via-transparent to-transparent',
                ring: 'hover:border-indigo-500/45',
                ctaHover: 'hover:border-indigo-500/60 hover:bg-indigo-500 hover:text-white',
              },
              {
                corner: 'border-cyan-500/60 group-hover:border-cyan-400',
                topLine: 'from-transparent via-cyan-400 to-transparent',
                sheen: 'from-cyan-500/[0.07] via-transparent to-transparent',
                ring: 'hover:border-cyan-500/45',
                ctaHover: 'hover:border-cyan-500/60 hover:bg-cyan-500 hover:text-slate-950',
              },
              {
                corner: 'border-rose-500/60 group-hover:border-rose-400',
                topLine: 'from-transparent via-rose-400 to-transparent',
                sheen: 'from-rose-500/[0.07] via-transparent to-transparent',
                ring: 'hover:border-rose-500/45',
                ctaHover: 'hover:border-rose-500/60 hover:bg-rose-500 hover:text-white',
              },
            ][idx % 4];

            return (
              <div
                key={study.id}
                className={`relative rounded-2xl bg-slate-900/90 border border-slate-800/80 ${palette.ring} ring-1 ring-inset ring-slate-900/5 dark:ring-white/[0.04] overflow-hidden flex flex-col justify-between shadow-[0_8px_28px_-12px_rgba(15,23,42,0.18)] hover:shadow-[0_22px_44px_-16px_rgba(15,23,42,0.3)] hover:-translate-y-1 transition-all duration-200 group`}
              >
                {/* Precision Top Accent Edge Hairline */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-10 top-0 z-20 h-[2px] bg-gradient-to-r ${palette.topLine} opacity-85 group-hover:inset-x-3 group-hover:opacity-100 transition-all duration-300`}
                />
                {/* Subtle Ambient Hover Sheen */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 bg-gradient-to-tl ${palette.sheen} opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-10`}
                />
                {/* Architectural 4-Corner Edge Brackets */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-0 left-0 z-20 w-4 h-4 rounded-tl-2xl border-t-2 border-l-2 ${palette.corner} transition-colors duration-200`}
                />
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-0 right-0 z-20 w-4 h-4 rounded-tr-2xl border-t-2 border-r-2 ${palette.corner} transition-colors duration-200`}
                />
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute bottom-0 left-0 z-20 w-4 h-4 rounded-bl-2xl border-b-2 border-l-2 ${palette.corner} opacity-60 group-hover:opacity-100 transition-all duration-200`}
                />
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute bottom-0 right-0 z-20 w-4 h-4 rounded-br-2xl border-b-2 border-r-2 ${palette.corner} opacity-60 group-hover:opacity-100 transition-all duration-200`}
                />

                <div className="relative z-10">
                  {/* Image Banner */}
                  <div className="h-52 w-full overflow-hidden relative bg-black/90">
                    <img
                      src={toSafeMediaUrl(study.image) || '/assets/logo.png'}
                      alt={`${study.title} – ${study.client} (${study.location})`}
                      width={800}
                      height={450}
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 opacity-100"
                      loading="lazy"
                    />
                    {/* Subtle bottom dark gradient for metadata legibility; uses pure black so light-theme slate overrides never bleach it */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none" />
                    <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs !text-white z-10 pointer-events-none">
                      <span className="font-bold !text-emerald-400 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">{study.category}</span>
                      <span className="flex items-center gap-1 !text-slate-100 text-[11px] font-semibold drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                        <MapPin className="w-3.5 h-3.5 !text-emerald-400" />
                        <span>{study.location}</span>
                      </span>
                    </div>
                  </div>

                  {/* Content */}
                  <div className="p-6">
                    <div className="text-xs text-slate-400 font-medium">{study.client}</div>
                    <h3 className="text-lg font-bold text-white mt-1 group-hover:text-emerald-400 transition-colors">
                      {study.title}
                    </h3>
                    <p className="mt-3 text-xs sm:text-sm text-slate-300 leading-relaxed font-normal">
                      {study.summary}
                    </p>

                    {/* Impact Metrics (Unboxed clean text) */}
                    <div className="mt-6 pt-4 border-t border-slate-800 grid grid-cols-3 gap-3">
                      {study.metrics.map((metric, i) => (
                        <div key={i}>
                          <div className="text-base sm:text-lg font-bold text-emerald-400 tracking-tight">
                            {metric.value}
                          </div>
                          <div className="text-[10px] text-slate-400 uppercase tracking-wider mt-0.5 font-medium">
                            {metric.label}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Tech Stack List */}
                    <div className="mt-5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                      <span className="font-semibold text-slate-400 mr-1">Stack:</span>
                      {study.technologies.map((tech, idxTech) => (
                        <span key={idxTech} className="after:content-['·'] after:ml-1.5 last:after:content-none text-slate-300">
                          {tech}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Action */}
                <div className="relative z-10 px-6 pb-6 pt-2">
                  <button
                    type="button"
                    onClick={() => onRequestCaseConsultation(study)}
                    aria-label={`Request Similar Case Consultation for ${study.title}`}
                    data-testid={`case-consultation-btn-${study.id}`}
                    className={`w-full py-2.5 px-4 rounded-xl border border-slate-700 bg-slate-950 text-xs font-semibold text-slate-200 flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer ${palette.ctaHover}`}
                  >
                    <span>Request Similar Case Consultation</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
