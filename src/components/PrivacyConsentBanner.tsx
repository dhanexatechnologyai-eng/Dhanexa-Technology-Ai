import React, { useEffect, useState } from 'react';
import { ShieldCheck, Lock, BarChart3, Mail, X } from 'lucide-react';
import {
  DPDP_NOTICE_VERSION,
  SiteConsentPreferences,
} from '../utils/dpdpCompliance.ts';

interface PrivacyConsentBannerProps {
  isOpen: boolean;
  preferences: SiteConsentPreferences;
  onSave: (prefs: Pick<SiteConsentPreferences, 'analytics' | 'communications'>) => void;
  onDismiss: () => void;
  onOpenPrivacyNotice: () => void;
}

/**
 * India DPDP Act 2023 Sec. 6 compliant Privacy Consent Banner.
 * All optional/non-essential toggles are OFF (unchecked) by default until the visitor
 * takes an affirmative opt-in action.
 */
export const PrivacyConsentBanner: React.FC<PrivacyConsentBannerProps> = ({
  isOpen,
  preferences,
  onSave,
  onDismiss,
  onOpenPrivacyNotice,
}) => {
  const [analyticsEnabled, setAnalyticsEnabled] = useState<boolean>(
    preferences.decided ? preferences.analytics : false
  );
  const [communicationsEnabled, setCommunicationsEnabled] = useState<boolean>(
    preferences.decided ? preferences.communications : false
  );

  useEffect(() => {
    if (isOpen) {
      setAnalyticsEnabled(preferences.decided ? preferences.analytics : false);
      setCommunicationsEnabled(preferences.decided ? preferences.communications : false);
    }
  }, [isOpen, preferences.decided, preferences.analytics, preferences.communications]);

  if (!isOpen) return null;

  const handleEssentialOnly = () => {
    setAnalyticsEnabled(false);
    setCommunicationsEnabled(false);
    onSave({ analytics: false, communications: false });
  };

  const handleSaveSelected = () => {
    onSave({
      analytics: analyticsEnabled,
      communications: communicationsEnabled,
    });
  };

  const handleClose = () => {
    onDismiss();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Privacy Consent Preferences"
      data-testid="privacy-consent-banner"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
    >
      <div className="w-full max-w-4xl max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900/95 backdrop-blur-md border border-slate-700/90 shadow-2xl shadow-slate-950/80 text-slate-100 p-4 sm:p-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-white">
                  Privacy Consent (India DPDP Act, 2023)
                </h2>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">
                  Off by Default · Notice v{DPDP_NOTICE_VERSION}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                Optional data processing is turned <strong className="text-white">off by default</strong>.
                Review and selectively enable only what you consent to. You can withdraw or change these choices anytime from your account or footer.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close Privacy Consent Banner with Essential Only"
            data-testid="consent-banner-close-btn"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Granular Toggles (Optional categories default to OFF) */}
        <div className="mt-3.5 grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {/* Essential */}
          <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">Essential Security</span>
                <span className="text-[10px] font-semibold text-emerald-400">Always On</span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400 leading-snug">
                Required for sign-in, session security, and submitting enquiry or demo forms.
              </p>
            </div>
          </div>

          {/* Analytics (OFF by default) */}
          <label
            htmlFor="dpdp-consent-analytics"
            className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-slate-700 flex items-start gap-2.5 cursor-pointer transition-colors"
          >
            <input
              id="dpdp-consent-analytics"
              type="checkbox"
              checked={analyticsEnabled}
              onChange={(e) => setAnalyticsEnabled(e.target.checked)}
              data-testid="consent-toggle-analytics"
              className="mt-0.5 w-4 h-4 rounded border-slate-600 bg-slate-900 text-emerald-500 focus:ring-emerald-500 shrink-0 cursor-pointer"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="text-xs font-semibold text-white">Anonymous Analytics</span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400 leading-snug">
                Count aggregate daily visits without storing personal identity.
              </p>
            </div>
          </label>

          {/* Product Communications (OFF by default) */}
          <label
            htmlFor="dpdp-consent-communications"
            className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-slate-700 flex items-start gap-2.5 cursor-pointer transition-colors"
          >
            <input
              id="dpdp-consent-communications"
              type="checkbox"
              checked={communicationsEnabled}
              onChange={(e) => setCommunicationsEnabled(e.target.checked)}
              data-testid="consent-toggle-communications"
              className="mt-0.5 w-4 h-4 rounded border-slate-600 bg-slate-900 text-emerald-500 focus:ring-emerald-500 shrink-0 cursor-pointer"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span className="text-xs font-semibold text-white">Product Updates</span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400 leading-snug">
                Optional email/WhatsApp updates on College ERP &amp; ShristiAI releases.
              </p>
            </div>
          </label>
        </div>

        {/* Actions (equal prominence, zero dark patterns) */}
        <div className="mt-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-3 border-t border-slate-800">
          <button
            type="button"
            onClick={onOpenPrivacyNotice}
            data-testid="consent-banner-notice-btn"
            className="text-xs font-semibold text-emerald-400 hover:underline text-left cursor-pointer"
          >
            Read Full DPDP Privacy Notice &amp; Grievance Officer &rarr;
          </button>

          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <button
              type="button"
              onClick={handleEssentialOnly}
              data-testid="consent-essential-only-btn"
              className="flex-1 sm:flex-initial min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              Essential Only
            </button>
            <button
              type="button"
              onClick={handleSaveSelected}
              data-testid="consent-save-preferences-btn"
              className="flex-1 sm:flex-initial min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Save Preferences
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
