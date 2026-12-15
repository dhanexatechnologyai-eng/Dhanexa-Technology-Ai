import React from 'react';
import {
  Sparkles,
  Users,
  Compass,
  HeartHandshake,
  GraduationCap,
  Briefcase,
  ShieldCheck,
  CheckCircle2,
  ArrowRight
} from 'lucide-react';

interface AboutSectionProps {
  onRequestDemo: () => void;
  onOpenEnquiry: () => void;
  onOpenPartnerModal?: () => void;
}

export const AboutSection: React.FC<AboutSectionProps> = ({
  onRequestDemo,
  onOpenEnquiry,
  onOpenPartnerModal,
}) => {
  return (
    <section id="about" className="py-20 bg-slate-900/30 border-t border-slate-800 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Editorial Kicker */}
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-2">
          <span>Our Vision & Heritage</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>Bhubaneswar, Odisha</span>
        </div>

        <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight max-w-3xl">
          Language-First AI & High-Impact Software for Odisha and Beyond
        </h2>

        {/* Goal Statement Card as clarified by the user */}
        <div className="mt-8 p-6 sm:p-8 rounded-2xl bg-gradient-to-r from-emerald-950/40 via-slate-900 to-indigo-950/40 border border-emerald-500/20 shadow-xl">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400 mb-3">
            <Compass className="w-4 h-4" />
            <span>The Dhanexa Mission Manifesto</span>
          </div>

          <blockquote className="text-base sm:text-lg text-slate-100 font-medium leading-relaxed italic border-l-2 border-emerald-400 pl-4 py-1">
            &ldquo;Our goal is to build a trusted digital home for Dhanexa Technologies and ShristiAI — showing how multilingual AI can empower Odisha’s people, preserve local languages, and make technology accessible to everyone.&rdquo;
          </blockquote>

          <p className="mt-4 text-xs sm:text-sm text-slate-300 leading-relaxed">
            Headquarter in Bhubaneswar, Dhanexa Technologies combines elite software engineering with linguistic research. By solving high-stakes automation problems in higher education and pioneering Odisha’s first multilingual AI model, we prove that world-class deep tech originates right here in Eastern India.
          </p>
        </div>

        {/* 4 Core Strategic Pillars */}
        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6" data-testid="about-pillars-grid">
          {[
            {
              number: '01.',
              title: 'Inclusive Regional AI',
              desc: 'ShristiAI makes advanced artificial intelligence accessible to 45M+ native Odia speakers in their mother tongue across voice and text channels.',
              icon: Sparkles,
              corner: 'border-emerald-500/55 group-hover:border-emerald-400',
              topLine: 'from-transparent via-emerald-400 to-transparent',
              sheen: 'from-emerald-500/[0.08] via-transparent to-transparent',
              ring: 'hover:border-emerald-500/45',
              iconBox: 'bg-emerald-500/10 border-emerald-500/30 group-hover:border-emerald-400/60 text-emerald-400',
            },
            {
              number: '02.',
              title: 'Higher Education Trust',
              desc: 'Our College ERP safeguards institutional integrity by replacing proxy-prone paper attendance with tamper-proof biometric and RFID automation.',
              icon: GraduationCap,
              corner: 'border-indigo-500/55 group-hover:border-indigo-400',
              topLine: 'from-transparent via-indigo-400 to-transparent',
              sheen: 'from-indigo-500/[0.08] via-transparent to-transparent',
              ring: 'hover:border-indigo-500/45',
              iconBox: 'bg-indigo-500/10 border-indigo-500/30 group-hover:border-indigo-400/60 text-indigo-400',
            },
            {
              number: '03.',
              title: 'Open Partnerships',
              desc: 'We collaborate with colleges, state research bodies, angel investors, and enterprise partners who share our commitment to digital equity.',
              icon: HeartHandshake,
              corner: 'border-cyan-500/55 group-hover:border-cyan-400',
              topLine: 'from-transparent via-cyan-400 to-transparent',
              sheen: 'from-cyan-500/[0.08] via-transparent to-transparent',
              ring: 'hover:border-cyan-500/45',
              iconBox: 'bg-cyan-500/10 border-cyan-500/30 group-hover:border-cyan-400/60 text-cyan-400',
            },
            {
              number: '04.',
              title: 'Local Tech Talent',
              desc: 'Providing premier engineering careers for Odisha’s brightest graduates, computer scientists, and computational linguists right here in Bhubaneswar.',
              icon: Users,
              corner: 'border-amber-500/55 group-hover:border-amber-400',
              topLine: 'from-transparent via-amber-400 to-transparent',
              sheen: 'from-amber-500/[0.08] via-transparent to-transparent',
              ring: 'hover:border-amber-500/45',
              iconBox: 'bg-amber-500/10 border-amber-500/30 group-hover:border-amber-400/60 text-amber-400',
            },
          ].map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.number}
                className={`relative overflow-hidden p-6 rounded-2xl bg-slate-950 border border-slate-800/80 ${pillar.ring} ring-1 ring-inset ring-slate-900/5 dark:ring-white/[0.04] shadow-[0_6px_22px_-10px_rgba(15,23,42,0.16)] hover:shadow-[0_18px_36px_-14px_rgba(15,23,42,0.28)] hover:-translate-y-1 transition-all duration-200 group`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-7 top-0 h-[2px] bg-gradient-to-r ${pillar.topLine} opacity-80 group-hover:inset-x-3 group-hover:opacity-100 transition-all duration-300`}
                />
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 bg-gradient-to-bl ${pillar.sheen} opacity-0 group-hover:opacity-100 transition-opacity duration-300`}
                />
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-0 left-0 w-3.5 h-3.5 rounded-tl-2xl border-t-2 border-l-2 ${pillar.corner} transition-colors duration-200`}
                />
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-0 right-0 w-3.5 h-3.5 rounded-tr-2xl border-t-2 border-r-2 ${pillar.corner} transition-colors duration-200`}
                />
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute bottom-0 left-0 w-3.5 h-3.5 rounded-bl-2xl border-b-2 border-l-2 ${pillar.corner} opacity-55 group-hover:opacity-100 transition-all duration-200`}
                />
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute bottom-0 right-0 w-3.5 h-3.5 rounded-br-2xl border-b-2 border-r-2 ${pillar.corner} opacity-55 group-hover:opacity-100 transition-all duration-200`}
                />

                <div className="relative z-10">
                  <div
                    className={`w-10 h-10 rounded-xl border ${pillar.iconBox} flex items-center justify-center mb-4 shadow-xs transition-all duration-200 group-hover:scale-105`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-white">
                    {pillar.number} {pillar.title}
                  </h3>
                  <p className="mt-2 text-xs text-slate-300 leading-relaxed font-normal">
                    {pillar.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Talent & Partnership Callouts */}
        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between">
            <div>
              <div className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                For Campuses & Enterprises
              </div>
              <h4 className="text-xl font-bold text-white mt-1">
                Deploy College ERP & ShristiAI in Your Institution
              </h4>
              <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                Join our pilot cohort of colleges across Odisha. We provide on-premise hardware setup, biometrics integration, and faculty onboarding within 30 days.
              </p>
            </div>
            <div className="mt-6">
              <button
                onClick={onRequestDemo}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-2"
              >
                <span>Book Institutional Consultation</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between">
            <div>
              <div className="text-xs font-semibold text-indigo-400 uppercase tracking-wider">
                For Investors, Researchers & Engineers
              </div>
              <h4 className="text-xl font-bold text-white mt-1">
                Collaborate with Odisha's Flagship AI Venture
              </h4>
              <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                We are actively looking for AI researchers, NLP linguists, full-stack developers, and strategic ecosystem partners passionate about regional language AI.
              </p>
            </div>
            <div className="mt-6">
              <button
                onClick={onOpenPartnerModal || onOpenEnquiry}
                className="px-4 py-2.5 rounded-xl border border-indigo-500/40 bg-gradient-to-r from-indigo-950/60 to-slate-900 hover:from-indigo-900/70 hover:to-slate-800 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-indigo-500/10 hover:shadow-indigo-500/20 active:scale-95 transition-all cursor-pointer group"
                title="Open Partner & Collaboration Application Form"
              >
                <span>Partner or Join Our Team</span>
                <ArrowRight className="w-3.5 h-3.5 text-indigo-400 group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
