import React, { useState, useMemo } from 'react';
import {
  ChevronDown,
  Search,
  HelpCircle,
  Sparkles,
  GraduationCap,
  MessageSquare,
  Phone,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  X
} from 'lucide-react';
import { FAQ_ITEMS, FAQ_CATEGORIES, FAQItem } from '../data/faqData.ts';

interface FAQSectionProps {
  onRequestDemo: () => void;
  onOpenEnquiry?: () => void;
}

export const FAQSection: React.FC<FAQSectionProps> = ({
  onRequestDemo,
  onOpenEnquiry,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [openItems, setOpenItems] = useState<Record<string, boolean>>({
    'erp-anti-proxy': true,
  });

  const toggleItem = (id: string) => {
    setOpenItems((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleExpandAll = () => {
    const allOpen: Record<string, boolean> = {};
    filteredItems.forEach((item) => {
      allOpen[item.id] = true;
    });
    setOpenItems(allOpen);
  };

  const handleCollapseAll = () => {
    setOpenItems({});
  };

  const filteredItems = useMemo(() => {
    return FAQ_ITEMS.filter((item) => {
      const matchesCategory =
        selectedCategory === 'all' || item.category === selectedCategory;

      if (!matchesCategory) return false;

      if (!searchQuery.trim()) return true;

      const q = searchQuery.toLowerCase();
      const inQuestion = item.question.toLowerCase().includes(q);
      const inAnswer = item.answer.toLowerCase().includes(q);
      const inTags = item.tags.some((tag) => tag.toLowerCase().includes(q));

      return inQuestion || inAnswer || inTags;
    });
  }, [selectedCategory, searchQuery]);

  return (
    <section id="faq" className="py-14 bg-slate-950 border-t border-slate-800 relative">
      {/* Decorative background glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-80 h-80 bg-emerald-500/5 blur-3xl rounded-full pointer-events-none" />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Compact Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-7">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400 mb-1.5">
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Answers &amp; Technical Insights</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Frequently Asked Questions
          </h2>

          <p className="mt-2 text-slate-300 text-xs sm:text-sm leading-relaxed font-normal">
            Key answers on Dhanexa’s College ERP, Biometric Face Attendance, native Odia ShristiAI engine, and enterprise software delivery.
          </p>
        </div>

        {/* Compact Search & Category Filter Controls */}
        <div className="space-y-3 mb-5">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
            {/* Search Box */}
            <div className="relative flex-1 max-w-md">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Search className="w-3.5 h-3.5" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search biometrics, WhatsApp, Odia..."
                className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-700 bg-slate-900/90 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all shadow-xs"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Clear search query"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Category Tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              {FAQ_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                    selectedCategory === cat.id
                      ? 'bg-emerald-500 text-slate-950 shadow-sm font-bold'
                      : 'bg-slate-900/80 text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-800'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Expand / Collapse All & Result Count Indicator */}
          <div className="flex items-center justify-between text-[11px] text-slate-400 border-b border-slate-800/80 pb-2">
            <span>
              Showing <strong className="text-white">{filteredItems.length}</strong> {filteredItems.length === 1 ? 'question' : 'questions'}
              {searchQuery && <span> matching &ldquo;{searchQuery}&rdquo;</span>}
            </span>

            <div className="flex items-center gap-2.5">
              <button
                onClick={handleExpandAll}
                className="hover:text-emerald-400 transition-colors font-medium cursor-pointer"
              >
                Expand All
              </button>
              <span className="text-slate-600">|</span>
              <button
                onClick={handleCollapseAll}
                className="hover:text-emerald-400 transition-colors font-medium cursor-pointer"
              >
                Collapse All
              </button>
            </div>
          </div>
        </div>

        {/* Compact 2-Column Accordion Questions Grid */}
        {filteredItems.length === 0 ? (
          <div className="py-10 text-center rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
            <HelpCircle className="w-8 h-8 text-slate-500 mx-auto mb-2" />
            <h3 className="text-sm font-bold text-white">No matching questions found</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              We couldn’t find an answer matching your query. Connect with our team directly for custom details.
            </p>
            <div className="mt-3.5 flex items-center justify-center gap-2.5">
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 text-xs font-medium text-slate-200 hover:text-white cursor-pointer"
              >
                Reset Filters
              </button>
              <button
                onClick={onRequestDemo}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
              >
                Ask Our Engineering Team
              </button>
            </div>
          </div>
        ) : (() => {
          const splitIndex =
            filteredItems.length === 9
              ? 4
              : Math.ceil(filteredItems.length / 2);
          const leftColumn = filteredItems.slice(0, splitIndex);
          const rightColumn = filteredItems.slice(splitIndex);

          const renderFaqCard = (item: FAQItem) => {
            const isOpen = !!openItems[item.id];
            const categoryLabel =
              item.category === 'college-erp'
                ? 'College ERP'
                : item.category === 'software-services'
                ? 'Software & Cloud'
                : item.category === 'shristi-ai'
                ? 'ShristiAI (Odia)'
                : 'Deployment & Security';

            return (
              <div
                key={item.id}
                className={`relative rounded-xl border transition-all duration-200 overflow-hidden group ${
                  isOpen
                    ? 'border-emerald-500/45 bg-slate-900 shadow-md shadow-emerald-500/5'
                    : 'border-slate-800/80 bg-slate-900/70 hover:border-emerald-500/35 hover:bg-slate-900'
                }`}
              >
                {/* Subtle top corner architectural accents */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 rounded-tl-xl border-t-2 border-l-2 transition-colors ${
                    isOpen ? 'border-emerald-400' : 'border-emerald-500/35 group-hover:border-emerald-400/80'
                  }`}
                />
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-0 right-0 w-2.5 h-2.5 rounded-tr-xl border-t-2 border-r-2 transition-colors ${
                    isOpen ? 'border-emerald-400' : 'border-emerald-500/35 group-hover:border-emerald-400/80'
                  }`}
                />

                <button
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  className="w-full px-4 py-2.5 text-left flex items-start justify-between gap-3 cursor-pointer focus:outline-none"
                  aria-expanded={isOpen}
                  aria-controls={`faq-answer-${item.id}`}
                  id={`faq-header-${item.id}`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider mb-0.5">
                      <span className="text-emerald-400">{categoryLabel}</span>
                      {item.featured && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="text-indigo-400 font-semibold normal-case tracking-normal">
                            Popular
                          </span>
                        </>
                      )}
                    </div>

                    <h3
                      className={`text-xs sm:text-[13px] font-bold leading-snug transition-colors ${
                        isOpen ? 'text-emerald-400' : 'text-white group-hover:text-emerald-300'
                      }`}
                    >
                      {item.question}
                    </h3>
                  </div>

                  <div
                    className={`w-6 h-6 mt-0.5 rounded-lg flex items-center justify-center shrink-0 border transition-all duration-200 ${
                      isOpen
                        ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400 rotate-180'
                        : 'border-slate-700/80 bg-slate-800/80 text-slate-400 group-hover:border-emerald-500/40'
                    }`}
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </div>
                </button>

                {/* Compact Expandable Answer */}
                {isOpen && (
                  <div
                    id={`faq-answer-${item.id}`}
                    role="region"
                    aria-labelledby={`faq-header-${item.id}`}
                    className="px-4 pb-3 pt-2 text-slate-300 text-xs leading-relaxed border-t border-slate-800/60"
                  >
                    <p className="font-normal">{item.answer}</p>

                    {/* Quiet inline topic tags */}
                    <div className="mt-2 pt-2 border-t border-slate-800/50 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                      <span className="font-semibold">Topics:</span>
                      {item.tags.map((tag, idx) => (
                        <span key={idx} className="text-slate-300">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          };

          return (
            <div
              className={`grid grid-cols-1 ${
                rightColumn.length > 0 ? 'md:grid-cols-2' : 'max-w-2xl mx-auto'
              } gap-3 items-start`}
              data-testid="faq-compact-grid"
            >
              <div className="flex flex-col gap-2.5">
                {leftColumn.map(renderFaqCard)}
              </div>
              {rightColumn.length > 0 && (
                <div className="flex flex-col gap-2.5">
                  {rightColumn.map(renderFaqCard)}
                </div>
              )}
            </div>
          );
        })()}

        {/* Compact Bottom CTA Card */}
        <div className="relative overflow-hidden mt-8 rounded-2xl bg-gradient-to-r from-emerald-950/60 via-slate-900 to-indigo-950/60 border border-slate-800 hover:border-emerald-500/40 p-5 sm:p-6 flex flex-col md:flex-row items-center justify-between gap-4 shadow-lg transition-all group">
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-10 top-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-400 to-transparent opacity-75 group-hover:inset-x-4 group-hover:opacity-100 transition-all duration-300" />
          <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 w-3.5 h-3.5 rounded-tl-2xl border-t-2 border-l-2 border-emerald-500/50 group-hover:border-emerald-400 transition-colors" />
          <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-3.5 h-3.5 rounded-tr-2xl border-t-2 border-r-2 border-emerald-500/50 group-hover:border-emerald-400 transition-colors" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 w-3.5 h-3.5 rounded-bl-2xl border-b-2 border-l-2 border-emerald-500/50 group-hover:border-emerald-400 opacity-55 group-hover:opacity-100 transition-all" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-3.5 h-3.5 rounded-br-2xl border-b-2 border-r-2 border-emerald-500/50 group-hover:border-emerald-400 opacity-55 group-hover:opacity-100 transition-all" />

          <div className="relative z-10 space-y-1 text-center md:text-left">
            <div className="flex items-center justify-center md:justify-start gap-1.5 text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Need Specialized Campus Assistance?</span>
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-white">
              Have questions about your institutional infrastructure?
            </h3>
            <p className="text-xs text-slate-300 max-w-xl font-normal">
              Our Bhubaneswar engineering team conducts technical walkthroughs, turnstile audits, and ERP demonstrations tailored to your campus or enterprise.
            </p>
          </div>

          <div className="relative z-10 flex flex-col sm:flex-row items-center gap-2.5 shrink-0 w-full md:w-auto">
            <button
              onClick={onRequestDemo}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs tracking-wide transition-all shadow-md shadow-emerald-500/20 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <GraduationCap className="w-4 h-4" />
              <span>Schedule On-Campus Demo</span>
            </button>

            <a
              href="https://wa.me/918280116812?text=Hello%20Dhanexa%20Technologies,%20I%20have%20questions%20about%20College%20ERP%20and%20software%20services"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white font-semibold text-xs transition-colors flex items-center justify-center gap-1.5"
            >
              <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
              <span>WhatsApp Helpline</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
