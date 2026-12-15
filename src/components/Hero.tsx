import React from 'react';
import {
  GraduationCap,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  MessageSquare,
  PlayCircle,
  Building2,
  Users
} from 'lucide-react';
import { HeroOrbit } from './HeroOrbit.tsx';

interface HeroProps {
  onExploreErp: () => void;
  onExploreShristiAi: () => void;
  onRequestDemo: () => void;
  onOpenEnquiry: () => void;
}

export const Hero: React.FC<HeroProps> = ({
  onExploreErp,
  onExploreShristiAi,
  onRequestDemo,
  onOpenEnquiry,
}) => {
  return (
    <section className="relative overflow-hidden pt-8 pb-14 sm:pt-12 sm:pb-20 lg:pt-20 lg:pb-28">
      {/* Background Decorative Gradients */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-emerald-500/10 blur-[130px] pointer-events-none rounded-full" />
      <div className="absolute top-1/3 right-10 w-[400px] h-[300px] bg-indigo-500/10 blur-[120px] pointer-events-none rounded-full" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
        <div className="grid grid-cols-1 min-[901px]:grid-cols-[minmax(0,55fr)_minmax(0,45fr)] gap-10 min-[901px]:gap-12 items-center">
          <div className="min-w-0 relative z-10">
          {/* Editorial Kicker */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-3.5 sm:mb-4 text-[11px] sm:text-xs font-semibold tracking-wider uppercase text-emerald-400">
            <span className="whitespace-nowrap">Dhanexa Technologies</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="whitespace-nowrap">Bhubaneswar, Odisha</span>
            <span aria-hidden="true" className="hidden sm:inline text-slate-600">·</span>
            <span className="basis-full sm:basis-auto whitespace-nowrap">Home of ShristiAI</span>
          </div>

          {/* Main Headline */}
          <h1 className="text-[30px] sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.14]">
            Software, AI &amp; Digital Solutions from <span className="text-emerald-400">Dhanexa</span>
          </h1>

          {/* Subtitle */}
          <p className="mt-4 sm:mt-6 text-[15px] sm:text-xl text-slate-300 leading-relaxed font-normal">
            We equip universities, colleges, and forward-thinking enterprises with{' '}
            <strong className="text-white font-semibold">ShristiAI</strong> — Odisha’s first multilingual AI assistant — and our battle-tested{' '}
            <strong className="text-white font-semibold">College ERP Attendance System</strong> that eliminates proxy attendance and keeps parents informed in real time.
          </p>

          {/* Value Highlights */}
          <div className="mt-6 sm:mt-8 flex flex-wrap gap-y-2.5 gap-x-5 text-xs sm:text-sm text-slate-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Biometric & RFID Smart Attendance</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Bilingual WhatsApp Parent Alerts</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Native Odia & Regional Language AI</span>
            </div>
          </div>

          {/* Primary Action Buttons */}
          <div className="mt-7 sm:mt-10 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-4">
            <button
              onClick={onRequestDemo}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 sm:px-6 py-3 sm:py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm sm:text-base transition-all shadow-lg shadow-emerald-500/25 active:scale-95 cursor-pointer"
            >
              <span>Request For ERP Demo</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              onClick={onExploreErp}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 sm:px-6 py-3 sm:py-3.5 rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 text-white font-semibold text-sm sm:text-base transition-all hover:border-slate-600 cursor-pointer"
            >
              <PlayCircle className="w-4 h-4 text-emerald-400" />
              <span>Try Interactive Sandbox</span>
            </button>

            <button
              onClick={onExploreShristiAi}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-3 sm:py-3.5 rounded-xl border border-indigo-500/30 bg-indigo-950/40 hover:bg-indigo-900/50 text-indigo-300 font-semibold text-sm transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <span>Experience ShristiAI</span>
            </button>
          </div>
          </div>

          {/* Right Column: Animated Solar-System Logo & Orbiting Feature Cards */}
          <div className="w-full min-w-0">
            <HeroOrbit />
          </div>
        </div>

        {/* Hero Proof Metrics Strip — 4 Distinct Color-Edged Architectural Stat Cards */}
        <div
          data-testid="hero-proof-metrics"
          className="mt-12 sm:mt-16 pt-8 sm:pt-10 border-t border-slate-800/80 grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5"
        >
          {/* Card 01: 20+ Colleges & Campuses (Cyan / Sky Edge Theme) */}
          <div className="hero-stat-card hero-stat-theme-cyan group relative overflow-hidden rounded-2xl p-4 sm:p-6 flex flex-col justify-between min-h-[172px] sm:min-h-[196px] transition-all duration-200">
            <span aria-hidden="true" className="hero-stat-top-bar" />
            <span aria-hidden="true" className="hero-stat-bottom-bar" />
            <span aria-hidden="true" className="hero-stat-sheen" />
            <span aria-hidden="true" className="hero-stat-corner hero-stat-corner-tl" />
            <span aria-hidden="true" className="hero-stat-corner hero-stat-corner-tr" />
            <span aria-hidden="true" className="hero-stat-corner hero-stat-corner-bl" />
            <span aria-hidden="true" className="hero-stat-corner hero-stat-corner-br" />
            <div className="relative z-10 flex items-center">
              <div className="hero-stat-icon w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
              </div>
            </div>
            <div className="relative z-10 mt-5 sm:mt-6">
              <div className="hero-stat-value-accent text-3xl sm:text-[38px] font-extrabold tracking-tight tabular-nums leading-none">
                20+
              </div>
              <div className="hero-stat-label text-[13px] sm:text-[15px] font-semibold mt-2.5 leading-snug">
                Colleges &amp; Campuses
              </div>
              <p className="hero-stat-desc text-[11px] sm:text-xs mt-1 leading-relaxed">
                Automated across Odisha &amp; Eastern India
              </p>
            </div>
          </div>

          {/* Card 02: 100% Proxy Elimination (Emerald Edge Theme) */}
          <div className="hero-stat-card hero-stat-theme-emerald group relative overflow-hidden rounded-2xl p-4 sm:p-6 flex flex-col justify-between min-h-[172px] sm:min-h-[196px] transition-all duration-200">
            <span aria-hidden="true" className="hero-stat-top-bar" />
            <span aria-hidden="true" className="hero-stat-bottom-bar" />
            <span aria-hidden="true" className="hero-stat-sheen" />
            <span aria-hidden="true" className="hero-stat-corner hero-stat-corner-tl" />
            <span aria-hidden="true" className="hero-stat-corner hero-stat-corner-tr" />
            <span aria-hidden="true" className="hero-stat-corner hero-stat-corner-bl" />
            <span aria-hidden="true" className="hero-stat-corner hero-stat-corner-br" />
            <div className="relative z-10 flex items-center">
              <div className="hero-stat-icon w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
              </div>
            </div>
            <div className="relative z-10 mt-5 sm:mt-6">
              <div className="hero-stat-value-accent text-3xl sm:text-[38px] font-extrabold tracking-tight tabular-nums leading-none">
                100%
              </div>
              <div className="hero-stat-label text-[13px] sm:text-[15px] font-semibold mt-2.5 leading-snug">
                Proxy Elimination
              </div>
              <p className="hero-stat-desc text-[11px] sm:text-xs mt-1 leading-relaxed">
                With liveness face recognition &amp; RFID
              </p>
            </div>
          </div>

          {/* Card 03: 120K+ Daily Student Check-Ins (Amber / Gold Edge Theme) */}
          <div className="hero-stat-card hero-stat-theme-amber group relative overflow-hidden rounded-2xl p-4 sm:p-6 flex flex-col justify-between min-h-[172px] sm:min-h-[196px] transition-all duration-200">
            <span aria-hidden="true" className="hero-stat-top-bar" />
            <span aria-hidden="true" className="hero-stat-bottom-bar" />
            <span aria-hidden="true" className="hero-stat-sheen" />
            <span aria-hidden="true" className="hero-stat-corner hero-stat-corner-tl" />
            <span aria-hidden="true" className="hero-stat-corner hero-stat-corner-tr" />
            <span aria-hidden="true" className="hero-stat-corner hero-stat-corner-bl" />
            <span aria-hidden="true" className="hero-stat-corner hero-stat-corner-br" />
            <div className="relative z-10 flex items-center">
              <div className="hero-stat-icon w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0">
                <Users className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
              </div>
            </div>
            <div className="relative z-10 mt-5 sm:mt-6">
              <div className="hero-stat-value-accent text-3xl sm:text-[38px] font-extrabold tracking-tight tabular-nums leading-none">
                120K+
              </div>
              <div className="hero-stat-label text-[13px] sm:text-[15px] font-semibold mt-2.5 leading-snug">
                Daily Student Check-Ins
              </div>
              <p className="hero-stat-desc text-[11px] sm:text-xs mt-1 leading-relaxed">
                Real-time attendance logs processed
              </p>
            </div>
          </div>

          {/* Card 04: Odia With Multilingual AI Engine (Indigo / Rose-Violet Edge Theme) */}
          <div className="hero-stat-card hero-stat-theme-indigo group relative overflow-hidden rounded-2xl p-4 sm:p-6 flex flex-col justify-between min-h-[172px] sm:min-h-[196px] transition-all duration-200">
            <span aria-hidden="true" className="hero-stat-top-bar" />
            <span aria-hidden="true" className="hero-stat-bottom-bar" />
            <span aria-hidden="true" className="hero-stat-sheen" />
            <span aria-hidden="true" className="hero-stat-corner hero-stat-corner-tl" />
            <span aria-hidden="true" className="hero-stat-corner hero-stat-corner-tr" />
            <span aria-hidden="true" className="hero-stat-corner hero-stat-corner-bl" />
            <span aria-hidden="true" className="hero-stat-corner hero-stat-corner-br" />
            <div className="relative z-10 flex items-center">
              <div className="hero-stat-icon w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0">
                <span aria-hidden="true" className="text-base sm:text-lg font-extrabold leading-none select-none">
                  ଓ
                </span>
              </div>
            </div>
            <div className="relative z-10 mt-5 sm:mt-6">
              <div className="hero-stat-value-accent text-2xl sm:text-[34px] font-extrabold tracking-tight leading-none">
                Odia With
              </div>
              <div className="hero-stat-label text-[13px] sm:text-[15px] font-semibold mt-2.5 leading-snug">
                Multilingual AI Engine
              </div>
              <p className="hero-stat-desc text-[11px] sm:text-xs mt-1 leading-relaxed">
                Odia, English, Hindi &amp; all regional languages
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
