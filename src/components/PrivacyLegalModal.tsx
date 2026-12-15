import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Mail,
  MapPin,
  Phone,
  Scale,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { submitDataPrivacyRequest } from '../lib/privacyService.ts';
import { DataPrivacyRequestType } from '../types/index.ts';
import {
  DPDP_DATA_CATEGORIES,
  DPDP_GRIEVANCE_OFFICER,
  DPDP_NOTICE_VERSION,
  DPDP_SUB_PROCESSORS,
} from '../utils/dpdpCompliance.ts';

export type LegalModalTab = 'privacy' | 'rights' | 'terms';

interface PrivacyLegalModalProps {
  isOpen: boolean;
  initialTab?: LegalModalTab;
  onClose: () => void;
}

export const PrivacyLegalModal: React.FC<PrivacyLegalModalProps> = ({
  isOpen,
  initialTab = 'privacy',
  onClose,
}) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<LegalModalTab>(initialTab);
  const [requestType, setRequestType] = useState<DataPrivacyRequestType>('grievance');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setSubmittedRef(null);
      setSubmitError(null);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const handleSubmitPrivacyTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (details.trim().length < 8) {
      setSubmitError('Please describe your request or grievance (minimum 8 characters).');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const created = await submitDataPrivacyRequest({
        user,
        requestType,
        details: details.trim(),
      });
      setSubmittedRef(created.id);
      setDetails('');
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to submit request right now. Please email our Grievance Officer.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dpdp-legal-modal-title"
      data-testid="privacy-legal-modal"
    >
      <div className="relative w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden text-slate-200">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h2 id="dpdp-legal-modal-title" className="text-sm sm:text-base font-bold text-white">
                Privacy Notice, DPDP Compliance &amp; Terms
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                India Digital Personal Data Protection Act, 2023 &amp; DPDP Rules, 2025 · Notice v{DPDP_NOTICE_VERSION}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Privacy and Terms modal"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 sm:px-6 pt-3 bg-slate-950/70 border-b border-slate-800 flex items-center gap-2 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('privacy')}
            className={`px-3 sm:px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              activeTab === 'privacy'
                ? 'border-emerald-400 text-emerald-300 bg-slate-900'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Privacy Notice (DPDP)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rights')}
            className={`px-3 sm:px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              activeTab === 'rights'
                ? 'border-emerald-400 text-emerald-300 bg-slate-900'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            <span>Your Rights &amp; Grievance</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('terms')}
            className={`px-3 sm:px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              activeTab === 'terms'
                ? 'border-emerald-400 text-emerald-300 bg-slate-900'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Terms of Service</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 p-4 sm:p-6 overflow-y-auto overscroll-contain space-y-5 text-xs leading-relaxed">
          {activeTab === 'privacy' && (
            <>
              <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-500/25 space-y-1.5">
                <div className="font-bold text-emerald-300 text-sm">
                  Itemized Notice under Section 5 (DPDP Act, 2023) &amp; Rule 3 (DPDP Rules, 2025)
                </div>
                <p className="text-slate-300">
                  Dhanexa Technologies Pvt. Ltd. (&ldquo;Data Fiduciary&rdquo;) processes personal data strictly
                  for the specific purposes stated below based on your free, specific, informed, unconditional,
                  and unambiguous affirmative consent, or certain legitimate uses permitted under Section 7
                  (such as employment administration).
                </p>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-bold text-white">1. Personal Data Collected, Purpose &amp; Retention</h3>
                <div className="space-y-2.5">
                  {DPDP_DATA_CATEGORIES.map((item) => (
                    <div
                      key={item.category}
                      className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1"
                    >
                      <div className="font-bold text-white">{item.category}</div>
                      <div className="text-slate-300">
                        <span className="text-slate-400 font-semibold">Data fields: </span>
                        {item.fields}
                      </div>
                      <div className="text-slate-300">
                        <span className="text-slate-400 font-semibold">Specific purpose: </span>
                        {item.purpose}
                      </div>
                      <div className="text-slate-300">
                        <span className="text-slate-400 font-semibold">Retention &amp; erasure (Rule 8): </span>
                        {item.retention}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-bold text-white">2. Data Processors &amp; Cloud Infrastructure</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {DPDP_SUB_PROCESSORS.map((proc) => (
                    <div
                      key={proc.name}
                      className="p-3 rounded-xl bg-slate-950 border border-slate-800"
                    >
                      <div className="font-semibold text-white">{proc.name}</div>
                      <div className="text-slate-400 mt-1">{proc.purpose}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-bold text-white">
                  3. Security Safeguards &amp; Breach Intimation (Sec. 8(5), Rules 6 &amp; 7)
                </h3>
                <ul className="list-disc pl-5 space-y-1 text-slate-300">
                  <li>TLS encryption in transit, role-based access control (RBAC), least-privilege Firestore/Storage isolation, and binary file-signature validation.</li>
                  <li>Consent audit metadata (timestamp, notice version, and stated purpose) is recorded for every enquiry, demo request, and partner submission (Sec. 6(10)).</li>
                  <li>In the event of a personal data breach, Dhanexa Technologies will notify the Data Protection Board of India (DPBI), CERT-In, and affected Data Principals without undue delay as mandated under Rule 7 of the DPDP Rules, 2025.</li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-sm font-bold text-white">
                  4. Children&apos;s &amp; Student Data Notice (Sec. 9 &amp; Rule 10)
                </h3>
                <p className="text-slate-300">
                  This public website is intended for institutional decision-makers, adult partners, and staff.
                  When Dhanexa College ERP is deployed by schools or colleges handling data of individuals under
                  18 years of age, the educational institution acts as Data Fiduciary and must obtain verifiable
                  parental/guardian consent under Section 9(1), with strict prohibition on behavioral tracking
                  or targeted advertising directed at children (Section 9(3)).
                </p>
              </div>
            </>
          )}

          {activeTab === 'rights' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="font-bold text-emerald-300">Right to Withdraw Consent (Sec. 6(4))</div>
                  <p className="text-slate-300">
                    Withdraw optional communication consent anytime from your Account modal with a single click—as
                    easily as consent was given.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="font-bold text-emerald-300">Right to Access Information (Sec. 11)</div>
                  <p className="text-slate-300">
                    Download a complete JSON summary of your account profile, consent records, and submitted
                    enquiries directly from your Account modal.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="font-bold text-emerald-300">Right to Correction &amp; Erasure (Sec. 12)</div>
                  <p className="text-slate-300">
                    Update profile details or permanently erase your customer account &amp; request deletion of
                    stored enquiry records directly via Account settings or below.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="font-bold text-emerald-300">Right to Grievance &amp; Nomination (Sec. 13–14)</div>
                  <p className="text-slate-300">
                    Raise privacy grievances with our Grievance Officer below, nominate a representative under
                    Sec. 14, or escalate unresolved complaints to the Data Protection Board of India.
                  </p>
                </div>
              </div>

              {/* Grievance Officer Card */}
              <div className="p-4 rounded-xl bg-slate-950 border border-emerald-500/30 space-y-2">
                <div className="font-bold text-white text-sm">
                  Designated Grievance Officer (Sec. 13, DPDP Act 2023)
                </div>
                <div className="text-slate-300 font-medium">
                  {DPDP_GRIEVANCE_OFFICER.role} · {DPDP_GRIEVANCE_OFFICER.organization}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-300 pt-1">
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <a
                      href={`mailto:${DPDP_GRIEVANCE_OFFICER.email}`}
                      className="text-emerald-300 hover:underline"
                    >
                      {DPDP_GRIEVANCE_OFFICER.email}
                    </a>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{DPDP_GRIEVANCE_OFFICER.phone}</span>
                  </div>
                </div>
                <div className="flex items-start gap-2 text-slate-400">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{DPDP_GRIEVANCE_OFFICER.address}</span>
                </div>
                <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-800">
                  Acknowledgment: <strong className="text-slate-200">{DPDP_GRIEVANCE_OFFICER.acknowledgmentSla}</strong> ·
                  Resolution: <strong className="text-slate-200">{DPDP_GRIEVANCE_OFFICER.resolutionSla}</strong>
                </div>
              </div>

              {/* Online Privacy Request Form (signed-in users) */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="font-bold text-white text-sm">
                  Submit a Data Principal Request / Grievance
                </div>
                {user ? (
                  submittedRef ? (
                    <div className="p-3 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-emerald-200 flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold">Request Logged ({submittedRef})</div>
                        <p className="text-[11px] text-emerald-200/80 mt-0.5">
                          Our Grievance Officer will acknowledge within 48 business hours and resolve within 15 working days.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitPrivacyTicket} className="space-y-3">
                      <div>
                        <label htmlFor="dpdp-req-type" className="block text-[11px] font-semibold text-slate-300 mb-1">
                          Request Category
                        </label>
                        <select
                          id="dpdp-req-type"
                          value={requestType}
                          onChange={(e) => setRequestType(e.target.value as DataPrivacyRequestType)}
                          className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                        >
                          <option value="grievance">Privacy Grievance / Complaint (Sec. 13)</option>
                          <option value="erasure">Personal Data Erasure Request (Sec. 12)</option>
                          <option value="correction">Data Correction / Update Request (Sec. 12)</option>
                          <option value="consent_withdrawal">Withdraw Consent (Sec. 6(4))</option>
                          <option value="data_access">Data Access / Summary Request (Sec. 11)</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="dpdp-req-details" className="block text-[11px] font-semibold text-slate-300 mb-1">
                          Details
                        </label>
                        <textarea
                          id="dpdp-req-details"
                          rows={3}
                          value={details}
                          onChange={(e) => setDetails(e.target.value)}
                          placeholder="Describe the personal data, enquiry reference ID, or privacy concern..."
                          className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      {submitError && <p className="text-[11px] text-rose-400">{submitError}</p>}
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{submitting ? 'Submitting...' : 'Submit Tracked Request'}</span>
                      </button>
                    </form>
                  )
                ) : (
                  <p className="text-slate-400">
                    Sign in to file a tracked in-portal privacy request, or email{' '}
                    <a href={`mailto:${DPDP_GRIEVANCE_OFFICER.email}`} className="text-emerald-400 hover:underline">
                      {DPDP_GRIEVANCE_OFFICER.email}
                    </a>{' '}
                    directly with your registered email or enquiry reference ID.
                  </p>
                )}
              </div>
            </>
          )}

          {activeTab === 'terms' && (
            <div className="space-y-4 text-slate-300">
              <div>
                <h3 className="text-sm font-bold text-white mb-1">1. Scope of Services</h3>
                <p>
                  This portal is operated by Dhanexa Technologies Pvt. Ltd. (Bhubaneswar, Odisha, India) to
                  showcase institutional ERP software, ShristiAI solutions, engineering services, demo scheduling,
                  partnership applications, and internal employee HR operations.
                </p>
              </div>
              <div>
                <h3 className="text-sm font-bold text-white mb-1">2. Acceptable Use &amp; Security</h3>
                <p>
                  Users agree not to attempt unauthorized access, automated scraping, credential stuffing,
                  upload of malicious scripts/executables, or interference with role-based portals (`/admin`,
                  `/employee`). Authenticated accounts must keep login credentials confidential.
                </p>
              </div>
              <div>
                <h3 className="text-sm font-bold text-white mb-1">3. Intellectual Property</h3>
                <p>
                  All Dhanexa Technologies branding, ShristiAI showcases, ERP designs, documentation, and
                  source materials remain the intellectual property of Dhanexa Technologies Pvt. Ltd.
                </p>
              </div>
              <div>
                <h3 className="text-sm font-bold text-white mb-1">4. Governing Law</h3>
                <p>
                  These terms and our Privacy Notice are governed by the laws of India, including the
                  Information Technology Act, 2000 and the Digital Personal Data Protection Act, 2023
                  (and DPDP Rules, 2025), subject to the jurisdiction of courts in Bhubaneswar, Odisha.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-950 border-t border-slate-800 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-400">
            Dhanexa Technologies Pvt. Ltd. · Bhubaneswar, Odisha
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
