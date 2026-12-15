import React, { useState } from 'react';
import {
  X,
  CheckCircle2,
  Building2,
  User,
  Phone,
  Mail,
  ArrowRight,
  ShieldCheck,
  MessageSquare,
  Sparkles,
  GraduationCap,
  Briefcase,
  Compass,
  Globe,
  Clock,
  Download,
  Users,
  HeartHandshake
} from 'lucide-react';
import { PartnerCategory, PartnerSubmission } from '../types/index.ts';
import { cleanPhoneNumber, isValidPhone, sanitizePhoneInput } from '../utils/leadValidation.ts';
import { downloadPartnershipReceiptPdf } from '../utils/pdfGenerator.ts';
import { buildConsentMetadata } from '../utils/dpdpCompliance.ts';

interface PartnerPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPartnerSubmitted: (
    submission: PartnerSubmission
  ) => Promise<{ synced: boolean; error?: string } | void> | void;
  onOpenPrivacyNotice?: () => void;
}

interface FormState {
  fullName: string;
  designation: string;
  organization: string;
  email: string;
  phone: string;
  category: PartnerCategory;
  city: string;
  website: string;
  timeline: 'immediate' | '1_month' | 'exploring';
  collaborationProposal: string;
  consent: boolean;
}

const CATEGORY_OPTIONS: { id: PartnerCategory; label: string; desc: string; icon: any }[] = [
  {
    id: 'academic_college',
    label: 'Academic ERP Partner',
    desc: 'Colleges & Universities seeking biometric attendance & ERP pilot rollout',
    icon: GraduationCap,
  },
  {
    id: 'enterprise_solution',
    label: 'Enterprise Partner',
    desc: 'Businesses requiring custom cloud software, GST suites, or ERP integration',
    icon: Building2,
  },
  {
    id: 'ai_nlp_researcher',
    label: 'AI & NLP Researcher',
    desc: 'Linguists, PhD scholars & labs advancing native Odia multilingual AI',
    icon: Sparkles,
  },
  {
    id: 'engineering_talent',
    label: 'Join Our Core Team',
    desc: 'Full-stack engineers, AI modelers & UI/UX designers seeking high-impact careers',
    icon: Briefcase,
  },
  {
    id: 'investor_ecosystem',
    label: 'Investor & Ecosystem',
    desc: 'Angel investors, state innovation funds & venture partners scaling regional tech',
    icon: Compass,
  },
  {
    id: 'channel_distributor',
    label: 'Hardware & Distributor',
    desc: 'Biometric device vendors, RFID suppliers & regional sales distributors',
    icon: HeartHandshake,
  },
];

export const PartnerPortalModal: React.FC<PartnerPortalModalProps> = ({
  isOpen,
  onClose,
  onPartnerSubmitted,
  onOpenPrivacyNotice,
}) => {
  const [formData, setFormData] = useState<FormState>({
    fullName: '',
    designation: '',
    organization: '',
    email: '',
    phone: '',
    category: 'academic_college',
    city: 'Bhubaneswar, Odisha',
    website: '',
    timeline: 'immediate',
    collaborationProposal: '',
    consent: false,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [websiteHp, setWebsiteHp] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedPartner, setSubmittedPartner] = useState<PartnerSubmission | null>(null);

  if (!isOpen) return null;

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!formData.fullName.trim() || formData.fullName.trim().length < 2) {
      newErrors.fullName = 'Full Name must be at least 2 characters.';
    }
    if (!formData.organization.trim() || formData.organization.trim().length < 2) {
      newErrors.organization = 'Organization / Institution name must be at least 2 characters.';
    }
    
    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.email.trim()) {
      newErrors.email = 'Official Email is required.';
    } else if (!emailRegex.test(formData.email.trim())) {
      newErrors.email = 'Please provide a valid email address.';
    }

    // Phone validation (strict 10-digit mobile number)
    if (!formData.phone.trim()) {
      newErrors.phone = 'Phone number is required.';
    } else if (!isValidPhone(formData.phone)) {
      newErrors.phone = 'Please enter a valid 10-digit mobile number.';
    }

    if (!formData.city.trim()) newErrors.city = 'City / Location is required.';
    if (!formData.collaborationProposal.trim() || formData.collaborationProposal.trim().length < 15) {
      newErrors.collaborationProposal = 'Please provide at least 15 characters describing your collaboration intent.';
    }

    if (!formData.consent) {
      newErrors.consent = 'You must authorize Dhanexa to contact you.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setErrors({});
    setIsSubmitting(true);
    const partnerId = `DX-PTR-${Math.floor(100000 + Math.random() * 900000)}`;
    const consentMeta = buildConsentMetadata('Partnership & Institutional Collaboration Evaluation');
    const cleanPhone = cleanPhoneNumber(formData.phone);
    const trimmedWebsite = formData.website.trim();

    const validationPayload = {
      id: partnerId,
      fullName: formData.fullName.trim(),
      designation: formData.designation.trim() || 'Representative',
      organization: formData.organization.trim(),
      email: formData.email.trim(),
      phone: cleanPhone,
      category: formData.category,
      city: formData.city.trim(),
      ...(trimmedWebsite ? { website: trimmedWebsite } : {}),
      timeline: formData.timeline,
      collaborationProposal: formData.collaborationProposal.trim(),
      consent: formData.consent,
      ...consentMeta,
      website_hp: websiteHp,
    };

    const submission: PartnerSubmission = {
      id: partnerId,
      createdAt: new Date().toISOString(),
      fullName: validationPayload.fullName,
      designation: validationPayload.designation,
      organization: validationPayload.organization,
      email: validationPayload.email,
      phone: cleanPhone,
      category: validationPayload.category,
      city: validationPayload.city,
      website: trimmedWebsite || undefined,
      timeline: validationPayload.timeline,
      collaborationProposal: validationPayload.collaborationProposal,
      status: 'new',
      ...consentMeta,
    };

    try {
      try {
        const verifyRes = await fetch('/api/partners/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(validationPayload),
        });
        if (!verifyRes.ok) {
          const body = await verifyRes.json().catch(() => ({}));
          setErrors({
            form: body.error || 'Please review your application fields and try again.',
          });
          return;
        }
      } catch (err) {
        if (!(err instanceof TypeError)) {
          setErrors({ form: 'Unable to verify application. Please try again.' });
          return;
        }
      }

      await onPartnerSubmitted(submission);
      setSubmittedPartner(submission);
      setWebsiteHp('');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadReceipt = () => {
    if (!submittedPartner) return;
    downloadPartnershipReceiptPdf(submittedPartner);
  };

  const handleResetAndClose = () => {
    setSubmittedPartner(null);
    setWebsiteHp('');
    setErrors({});
    setFormData((prev) => ({ ...prev, consent: false }));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-in fade-in">
      <div className="relative w-full max-w-3xl max-h-[90dvh] bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        {/* Modal Top Header Bar */}
        <div className="p-4 sm:p-6 border-b border-slate-800 bg-gradient-to-r from-indigo-950/60 via-slate-900 to-emerald-950/60 flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
              <Sparkles className="w-4 h-4" />
              <span>Dhanexa Strategic Ecosystem Portal</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Partner with Dhanexa or Join Our Team
            </h3>
            <p className="text-xs text-slate-300">
              Onboarding academic institutions, research collaborators, enterprise partners, and high-impact engineering talent in Odisha.
            </p>
          </div>

          <button
            onClick={handleResetAndClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="Close Partner Portal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="flex-1 p-5 sm:p-8 overflow-y-auto overscroll-contain">
          {submittedPartner ? (
            /* Successful Submission Confirmation */
            <div className="py-6 space-y-6 text-center animate-in zoom-in-95">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 mx-auto flex items-center justify-center shadow-lg shadow-emerald-500/10">
                <CheckCircle2 className="w-9 h-9" />
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                  Application Successfully Received
                </span>
                <h4 className="text-2xl font-extrabold text-white">
                  Welcome to Dhanexa Ecosystem!
                </h4>
                <p className="text-sm text-slate-300 max-w-lg mx-auto">
                  Thank you, <strong className="text-white font-semibold">{submittedPartner.fullName}</strong>. Your collaboration application for <strong className="text-white font-semibold">{submittedPartner.organization}</strong> has been logged into our leadership review pipeline.
                </p>
              </div>

              {/* Reference Card */}
              <div className="max-w-md mx-auto p-4 rounded-2xl bg-slate-950 border border-slate-800 text-left space-y-2 text-xs text-slate-300">
                <div className="flex justify-between items-center pb-2 border-b border-slate-800">
                  <span className="text-slate-400">Reference Tracking ID:</span>
                  <span className="font-mono font-bold text-emerald-400 text-sm">{submittedPartner.id}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Category:</span>
                  <span className="font-semibold text-white capitalize">{submittedPartner.category.replace('_', ' ')}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Contact Email:</span>
                  <span className="text-slate-200">{submittedPartner.email}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Phone:</span>
                  <span className="text-slate-200">{submittedPartner.phone}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">HQ Desk:</span>
                  <span className="text-slate-200">O-Hub, SEZ Patia, Bhubaneswar</span>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleDownloadReceipt}
                  className="px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs flex items-center gap-2 cursor-pointer transition-colors shadow-sm"
                >
                  <Download className="w-4 h-4 text-emerald-400" />
                  <span>Download Summary Receipt (.pdf)</span>
                </button>

                <a
                  href={`https://wa.me/918280116812?text=Hello%20Dhanexa%20Leadership,%20I%20have%20submitted%20partnership%20application%20${submittedPartner.id}%20for%20${encodeURIComponent(submittedPartner.organization)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-2 cursor-pointer transition-colors shadow-md shadow-emerald-500/20"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>WhatsApp Leadership Desk</span>
                </a>
              </div>

              <div className="pt-4">
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  className="text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  Close &amp; Return to Home
                </button>
              </div>
            </div>
          ) : (
            /* Main Data Collection Form */
            <form onSubmit={handleSubmit} className="space-y-6">
              <div aria-hidden="true" className="sr-only">
                <label htmlFor="partner-website-hp">Company Website</label>
                <input
                  id="partner-website-hp"
                  name="website_hp"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={websiteHp}
                  onChange={(e) => setWebsiteHp(e.target.value)}
                />
              </div>
              {/* Step 1: Select Partner Category */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                  1. Select Partnership or Role Category *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {CATEGORY_OPTIONS.map((cat) => {
                    const Icon = cat.icon;
                    const isSelected = formData.category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setFormData({ ...formData, category: cat.id })}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? 'border-emerald-400 bg-emerald-500/10 shadow-md shadow-emerald-500/10'
                            : 'border-slate-800 bg-slate-950/70 hover:border-slate-700 hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1.5">
                          <Icon className={`w-4 h-4 ${isSelected ? 'text-emerald-400' : 'text-slate-400'}`} />
                          <span className={`text-xs font-bold ${isSelected ? 'text-white' : 'text-slate-200'}`}>
                            {cat.label}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-tight">
                          {cat.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Contact & Organization Details */}
              <div className="pt-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-3">
                  2. Organization &amp; Representative Details
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Full Name */}
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Full Name *
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                      <input
                        type="text"
                        value={formData.fullName}
                        onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                        placeholder="e.g. Dr. Bikash Samantaray"
                        className={`w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border text-white text-xs focus:outline-none transition-colors ${
                          errors.fullName ? 'border-rose-500 focus:border-rose-500' : 'border-slate-800 focus:border-emerald-500'
                        }`}
                      />
                    </div>
                    {errors.fullName && <p className="text-[11px] text-rose-400 mt-1">{errors.fullName}</p>}
                  </div>

                  {/* Designation / Role */}
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Designation / Role
                    </label>
                    <div className="relative">
                      <Briefcase className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                      <input
                        type="text"
                        value={formData.designation}
                        onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                        placeholder="e.g. Principal / Founder / AI Engineer"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none focus:border-emerald-500 transition-colors"
                      />
                    </div>
                  </div>

                  {/* Organization Name */}
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Organization / College / Company *
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                      <input
                        type="text"
                        value={formData.organization}
                        onChange={(e) => setFormData({ ...formData, organization: e.target.value })}
                        placeholder="e.g. Kalinga Institute of Engineering"
                        className={`w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border text-white text-xs focus:outline-none transition-colors ${
                          errors.organization ? 'border-rose-500 focus:border-rose-500' : 'border-slate-800 focus:border-emerald-500'
                        }`}
                      />
                    </div>
                    {errors.organization && <p className="text-[11px] text-rose-400 mt-1">{errors.organization}</p>}
                  </div>

                  {/* Official Email */}
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Official Email *
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                      <input
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        placeholder="e.g. contact@institution.ac.in"
                        className={`w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border text-white text-xs focus:outline-none transition-colors ${
                          errors.email ? 'border-rose-500 focus:border-rose-500' : 'border-slate-800 focus:border-emerald-500'
                        }`}
                      />
                    </div>
                    {errors.email && <p className="text-[11px] text-rose-400 mt-1">{errors.email}</p>}
                  </div>

                  {/* Phone / WhatsApp */}
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Phone / WhatsApp Number *
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={formData.phone}
                        onChange={(e) => {
                          const capped = sanitizePhoneInput(e.target.value);
                          setFormData({ ...formData, phone: capped });
                          if (errors.phone && capped.length === 10) {
                            setErrors((prev) => ({ ...prev, phone: '' }));
                          }
                        }}
                        placeholder="10-digit number"
                        className={`w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border text-white text-xs focus:outline-none transition-colors ${
                          errors.phone ? 'border-rose-500 focus:border-rose-500' : 'border-slate-800 focus:border-emerald-500'
                        }`}
                      />
                    </div>
                    {errors.phone && <p className="text-[11px] text-rose-400 mt-1">{errors.phone}</p>}
                  </div>

                  {/* City & State */}
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      City &amp; State *
                    </label>
                    <input
                      type="text"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      placeholder="e.g. Bhubaneswar, Odisha"
                      className={`w-full px-3 py-2.5 rounded-xl bg-slate-950 border text-white text-xs focus:outline-none transition-colors ${
                        errors.city ? 'border-rose-500 focus:border-rose-500' : 'border-slate-800 focus:border-emerald-500'
                      }`}
                    />
                    {errors.city && <p className="text-[11px] text-rose-400 mt-1">{errors.city}</p>}
                  </div>
                </div>

                {/* Website / LinkedIn URL */}
                <div className="mt-4">
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Website, LinkedIn, or Portfolio Link (Optional)
                  </label>
                  <div className="relative">
                    <Globe className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                    <input
                      type="url"
                      value={formData.website}
                      onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                      placeholder="https://..."
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:outline-none focus:border-emerald-500 transition-colors"
                    />
                  </div>
                </div>
              </div>

              {/* Step 3: Timeline & Collaboration Proposal */}
              <div className="pt-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-3">
                  3. Proposal &amp; Partnership Scope
                </div>

                <div className="mb-4">
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Proposed Collaboration Timeline *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { id: 'immediate', label: 'Immediate (Within 30 Days)' },
                      { id: '1_month', label: 'Next 1–3 Months' },
                      { id: 'exploring', label: 'Exploring Strategic Fit' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFormData({ ...formData, timeline: opt.id as any })}
                        className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer border text-center ${
                          formData.timeline === opt.id
                            ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                            : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Collaboration Scope / Proposed Integration / Candidate Bio *
                  </label>
                  <textarea
                    rows={4}
                    value={formData.collaborationProposal}
                    onChange={(e) => setFormData({ ...formData, collaborationProposal: e.target.value })}
                    placeholder="Describe how your institution, business, or background aligns with Dhanexa. For colleges: mention student count and campuses. For engineers/linguists: mention your stack and research focus."
                    className={`w-full p-3 rounded-xl bg-slate-950 border text-white text-xs focus:outline-none transition-colors ${
                      errors.collaborationProposal
                        ? 'border-rose-500 focus:border-rose-500'
                        : 'border-slate-800 focus:border-emerald-500'
                    }`}
                  />
                  {errors.collaborationProposal && (
                    <p className="text-[11px] text-rose-400 mt-1">{errors.collaborationProposal}</p>
                  )}
                </div>
              </div>

              {/* Consent & Data Privacy (DPDP Act 2023 Sec. 6 Affirmative Opt-In) */}
              <div className="pt-1">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.consent}
                    onChange={(e) => setFormData({ ...formData, consent: e.target.checked })}
                    data-testid="partner-consent-checkbox"
                    className="mt-0.5 rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 cursor-pointer"
                  />
                  <span className="text-[11px] text-slate-400 leading-normal">
                    I explicitly consent to Dhanexa Technologies Pvt. Ltd. processing these details to evaluate and respond to my partnership proposal in accordance with the{' '}
                    {onOpenPrivacyNotice ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          onOpenPrivacyNotice();
                        }}
                        className="text-emerald-400 underline hover:text-emerald-300 font-semibold cursor-pointer"
                      >
                        Privacy Notice (DPDP)
                      </button>
                    ) : (
                      <span className="text-emerald-400 font-semibold">Privacy Notice (DPDP)</span>
                    )}
                    . I may withdraw consent or request erasure at any time.
                  </span>
                </label>
                {errors.consent && <p className="text-[11px] text-rose-400 mt-1">{errors.consent}</p>}
              </div>

              {errors.form && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200"
                >
                  {errors.form}
                </div>
              )}

              {/* Actions */}
              <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Confidential review by Dhanexa Leadership</span>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleResetAndClose}
                    className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-95 transition-all cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                        <span>Submitting Application...</span>
                      </>
                    ) : (
                      <>
                        <span>Submit Partnership Application</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
