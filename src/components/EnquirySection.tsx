import React, { useState } from 'react';
import {
  MessageSquare,
  Send,
  CheckCircle2,
  Phone,
  Mail,
  Download,
  Building2,
  User,
  ArrowRight
} from 'lucide-react';
import { SERVICES_DATA } from '../data/servicesData.ts';
import { DEFAULT_SITE_SETTINGS } from '../lib/adminService.ts';
import { ServiceDetail, ServiceId, EnquirySubmission, SiteSettings } from '../types/index.ts';
import {
  validateLeadForm,
  LeadFormInput,
  cleanPhoneNumber,
  sanitizePhoneInput,
} from '../utils/leadValidation.ts';
import { OfficeLocationMapCard } from './OfficeLocationMapCard.tsx';
import { buildConsentMetadata } from '../utils/dpdpCompliance.ts';

interface EnquirySectionProps {
  services?: ServiceDetail[];
  siteSettings?: SiteSettings;
  selectedServiceId: ServiceId;
  onServiceChange: (serviceId: ServiceId) => void;
  onEnquirySubmitted: (
    submission: EnquirySubmission
  ) => Promise<{ synced: boolean; error?: string } | void> | void;
  onRequestDemo: () => void;
  onOpenPrivacyNotice?: () => void;
}

export const EnquirySection: React.FC<EnquirySectionProps> = ({
  services,
  siteSettings,
  selectedServiceId,
  onServiceChange,
  onEnquirySubmitted,
  onRequestDemo,
  onOpenPrivacyNotice,
}) => {
  const sourceServices = (services && services.length > 0 ? services : SERVICES_DATA).filter(
    (s) => s.published !== false && !s.deletedAt
  );
  const cfg = siteSettings || DEFAULT_SITE_SETTINGS;
  const waDigits = (cfg.whatsappNumber || '918280116812').replace(/\D/g, '');
  const telPrimary = (cfg.primaryPhone || '+91 82801 16812').replace(/[^+\d]/g, '');

  const [formData, setFormData] = useState<LeadFormInput>({
    name: '',
    phone: '',
    email: '',
    organization: '',
    serviceId: selectedServiceId,
    message: '',
    consent: false,
    type: 'general_enquiry',
  });
  const [websiteHp, setWebsiteHp] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedBrief, setSubmittedBrief] = useState<{
    id: string;
    submission: EnquirySubmission;
    synced: boolean;
  } | null>(null);

  // Sync if parent updates selected service
  React.useEffect(() => {
    setFormData((prev) => ({ ...prev, serviceId: selectedServiceId }));
  }, [selectedServiceId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cfg.bookingsPaused) return;
    const validation = validateLeadForm(formData);

    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    const submissionId = `DX-ENQ-${Math.floor(100000 + Math.random() * 900000)}`;
    const currentService = sourceServices.find((s) => s.id === formData.serviceId);
    const serviceName = currentService ? currentService.title : 'General Consultation';

    const consentMeta = buildConsentMetadata('Project Consultation & Service Enquiry Response');
    const submission: EnquirySubmission = {
      id: submissionId,
      createdAt: new Date().toISOString(),
      name: formData.name.trim(),
      phone: cleanPhoneNumber(formData.phone),
      email: formData.email.trim(),
      organization: formData.organization.trim(),
      serviceId: (formData.serviceId as ServiceId) || 'college-erp',
      serviceName,
      message: formData.message || '',
      status: 'new',
      type: 'general_enquiry',
      ...consentMeta,
    };

    try {
      try {
        const verifyRes = await fetch('/api/leads/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: submission.id,
            name: submission.name,
            phone: submission.phone,
            email: submission.email,
            organization: submission.organization,
            serviceId: submission.serviceId,
            serviceName: submission.serviceName,
            message: submission.message,
            type: submission.type,
            ...consentMeta,
            website_hp: websiteHp,
          }),
        });
        if (!verifyRes.ok) {
          const payload = (await verifyRes.json().catch(() => ({}))) as {
            error?: string;
            details?: Record<string, string>;
          };
          setErrors({
            ...(payload.details || {}),
            ...(payload.error ? { form: payload.error } : {}),
          });
          return;
        }
      } catch (err) {
        if (!(err instanceof TypeError)) {
          throw err;
        }
      }

      const res = await onEnquirySubmitted(submission);
      setSubmittedBrief({
        id: submissionId,
        submission,
        synced: res ? res.synced !== false : true,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadBrief = async () => {
    if (!submittedBrief) return;
    const { downloadProjectBriefPdf } = await import('../utils/pdfGenerator.ts');
    downloadProjectBriefPdf(submittedBrief.submission, siteSettings);
  };

  const handleResetForm = () => {
    setSubmittedBrief(null);
    setWebsiteHp('');
    setFormData({
      name: '',
      phone: '',
      email: '',
      organization: '',
      serviceId: selectedServiceId,
      message: '',
      consent: false,
      type: 'general_enquiry',
    });
  };

  return (
    <section id="enquiry" className="py-20 bg-slate-950 border-t border-slate-800 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          {/* Left Column: Contact Channels & Regional Office Information */}
          <div className="lg:col-span-5 space-y-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-2">
                <span>Start a Project</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>Fast 24-Hour Response</span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                Let’s Engineer Your Next Solution
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed font-normal">
                Whether you need biometric College ERP rollout across campus, multilingual ShristiAI integration, or enterprise custom software, our engineering team in Bhubaneswar is ready to consult.
              </p>
            </div>

            {/* Direct Contact Cards */}
            <div className="space-y-3.5 pt-2" data-testid="enquiry-contact-cards">
              <a
                href={`https://wa.me/${waDigits}?text=Hello%20Dhanexa%20Technologies,%20I%20would%20like%20to%20consult%20regarding%20a%20project`}
                target="_blank"
                rel="noopener noreferrer"
                className="relative overflow-hidden p-4 rounded-2xl bg-slate-900/80 border border-slate-800/80 hover:border-emerald-500/50 ring-1 ring-inset ring-slate-900/5 dark:ring-white/[0.04] shadow-[0_6px_20px_-10px_rgba(15,23,42,0.14)] hover:shadow-[0_14px_30px_-14px_rgba(16,185,129,0.22)] hover:-translate-y-0.5 flex items-center justify-between group transition-all duration-200"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-8 top-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-400 to-transparent opacity-80 group-hover:inset-x-3 group-hover:opacity-100 transition-all duration-300"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-bl from-emerald-500/[0.08] via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                />
                <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 w-3 h-3 rounded-tl-2xl border-t-2 border-l-2 border-emerald-500/55 group-hover:border-emerald-400 transition-colors" />
                <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-3 h-3 rounded-tr-2xl border-t-2 border-r-2 border-emerald-500/55 group-hover:border-emerald-400 transition-colors" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 w-3 h-3 rounded-bl-2xl border-b-2 border-l-2 border-emerald-500/55 group-hover:border-emerald-400 opacity-55 group-hover:opacity-100 transition-all" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 rounded-br-2xl border-b-2 border-r-2 border-emerald-500/55 group-hover:border-emerald-400 opacity-55 group-hover:opacity-100 transition-all" />

                <div className="relative z-10 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 group-hover:border-emerald-400/60 flex items-center justify-center text-emerald-400 transition-all group-hover:scale-105">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Direct WhatsApp Helpline</div>
                    <div className="text-sm font-bold text-white group-hover:text-emerald-400 transition-colors">
                      {cfg.primaryPhone}
                    </div>
                  </div>
                </div>
                <span className="relative z-10 text-xs font-bold text-emerald-400 group-hover:translate-x-0.5 transition-transform">
                  Chat Now &rarr;
                </span>
              </a>

              <div className="relative overflow-hidden p-4 rounded-2xl bg-slate-900/80 border border-slate-800/80 hover:border-indigo-500/50 ring-1 ring-inset ring-slate-900/5 dark:ring-white/[0.04] shadow-[0_6px_20px_-10px_rgba(15,23,42,0.14)] hover:shadow-[0_14px_30px_-14px_rgba(99,102,241,0.22)] hover:-translate-y-0.5 flex items-center justify-between group transition-all duration-200">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-8 top-0 h-[2px] bg-gradient-to-r from-transparent via-indigo-400 to-transparent opacity-80 group-hover:inset-x-3 group-hover:opacity-100 transition-all duration-300"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-bl from-indigo-500/[0.08] via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                />
                <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 w-3 h-3 rounded-tl-2xl border-t-2 border-l-2 border-indigo-500/55 group-hover:border-indigo-400 transition-colors" />
                <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-3 h-3 rounded-tr-2xl border-t-2 border-r-2 border-indigo-500/55 group-hover:border-indigo-400 transition-colors" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 w-3 h-3 rounded-bl-2xl border-b-2 border-l-2 border-indigo-500/55 group-hover:border-indigo-400 opacity-55 group-hover:opacity-100 transition-all" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 rounded-br-2xl border-b-2 border-r-2 border-indigo-500/55 group-hover:border-indigo-400 opacity-55 group-hover:opacity-100 transition-all" />

                <div className="relative z-10 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/30 group-hover:border-indigo-400/60 flex items-center justify-center text-indigo-400 transition-all group-hover:scale-105">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Official Telephone Desk</div>
                    <div className="flex flex-wrap items-center gap-x-2 text-sm font-bold text-white">
                      <a href={`tel:${telPrimary}`} className="hover:text-indigo-400 transition-colors">
                        {cfg.primaryPhone}
                      </a>
                    </div>
                  </div>
                </div>
                <span className="relative z-10 text-xs font-bold text-indigo-400">Call Us</span>
              </div>

              <a
                href={`mailto:${cfg.email}`}
                className="relative overflow-hidden p-4 rounded-2xl bg-slate-900/80 border border-slate-800/80 hover:border-cyan-500/50 ring-1 ring-inset ring-slate-900/5 dark:ring-white/[0.04] shadow-[0_6px_20px_-10px_rgba(15,23,42,0.14)] hover:shadow-[0_14px_30px_-14px_rgba(6,182,212,0.22)] hover:-translate-y-0.5 flex items-center justify-between group transition-all duration-200"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-8 top-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent opacity-80 group-hover:inset-x-3 group-hover:opacity-100 transition-all duration-300"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-bl from-cyan-500/[0.08] via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                />
                <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 w-3 h-3 rounded-tl-2xl border-t-2 border-l-2 border-cyan-500/55 group-hover:border-cyan-400 transition-colors" />
                <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-3 h-3 rounded-tr-2xl border-t-2 border-r-2 border-cyan-500/55 group-hover:border-cyan-400 transition-colors" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 w-3 h-3 rounded-bl-2xl border-b-2 border-l-2 border-cyan-500/55 group-hover:border-cyan-400 opacity-55 group-hover:opacity-100 transition-all" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 rounded-br-2xl border-b-2 border-r-2 border-cyan-500/55 group-hover:border-cyan-400 opacity-55 group-hover:opacity-100 transition-all" />

                <div className="relative z-10 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 group-hover:border-cyan-400/60 flex items-center justify-center text-cyan-400 transition-all group-hover:scale-105">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Official Business Email</div>
                    <div className="text-sm font-bold text-white group-hover:text-cyan-400 transition-colors">
                      {cfg.email}
                    </div>
                  </div>
                </div>
                <span className="relative z-10 text-xs font-bold text-cyan-400">Email Us</span>
              </a>
            </div>

            {/* Office Location Map (replaces the text-only HQ card; click marker for full address & contact details) */}
            <OfficeLocationMapCard
              address={cfg.address}
              phone={cfg.primaryPhone}
              email={cfg.email}
              officeHours={cfg.officeHours}
            />
          </div>

          {/* Right Column: Enquiry Form & Downloadable Brief */}
          <div className="lg:col-span-7">
            <div className="p-6 sm:p-8 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl">
              {submittedBrief ? (
                /* Submission Complete Card */
                <div className="text-center py-6">
                  <div className="w-14 h-14 bg-emerald-500/20 border border-emerald-500/40 rounded-full flex items-center justify-center mx-auto text-emerald-400">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>

                  <h3 className="text-2xl font-bold text-white mt-4">
                    Enquiry Logged Successfully!
                  </h3>

                  <p className="mt-2 text-xs sm:text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
                    Thank you! Reference ID <strong className="text-emerald-400 font-mono">{submittedBrief.id}</strong> has been assigned. Our senior solutions engineer from Bhubaneswar will contact you within 24 hours.
                  </p>

                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleDownloadBrief}
                      data-testid="download-project-brief-pdf"
                      className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-emerald-400" />
                      <span>Download Project Brief (.pdf)</span>
                    </button>

                    <button
                      onClick={handleResetForm}
                      className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
                    >
                      Submit Another Query
                    </button>
                  </div>
                </div>
              ) : (
                /* Enquiry Form */
                <div>
                  <h3 className="text-xl font-bold text-white">Project Consultation Form</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Fill in your project requirements below to receive a customized scope analysis and quote.
                  </p>

                  {cfg.bookingsPaused ? (
                    <div
                      data-testid="enquiry-bookings-paused-notice"
                      className="mt-6 p-5 rounded-xl bg-amber-950/40 border border-amber-800/50 text-amber-200 space-y-3"
                    >
                      <div className="text-sm font-bold">
                        Online Consultation Intake Temporarily Paused
                      </div>
                      <p className="text-xs leading-relaxed">
                        {cfg.bookingsPausedMessage ||
                          'Our engineering team is currently operating at full onboarding capacity. Please reach us directly on WhatsApp or phone for immediate priority scheduling.'}
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <a
                          href={`https://wa.me/${waDigits}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
                        >
                          Chat on WhatsApp
                        </a>
                        <a
                          href={`tel:${telPrimary}`}
                          className="px-4 py-2 rounded-lg border border-slate-700 bg-slate-900 text-slate-200 font-semibold text-xs"
                        >
                          Call {cfg.primaryPhone}
                        </a>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                    <input
                      type="text"
                      name="website_hp"
                      value={websiteHp}
                      onChange={(e) => setWebsiteHp(e.target.value)}
                      tabIndex={-1}
                      autoComplete="off"
                      aria-hidden="true"
                      className="sr-only"
                    />
                    {/* Name & Phone Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Full Name *
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                          <input
                            type="text"
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            placeholder="e.g. Priyabrata Mohanty"
                            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        {errors.name && <p className="text-[11px] text-rose-400 mt-1">{errors.name}</p>}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          WhatsApp / Phone *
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
                            aria-label="WhatsApp / Phone Number (10 digits)"
                            data-testid="enquiry-phone-input"
                            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        {errors.phone && <p className="text-[11px] text-rose-400 mt-1">{errors.phone}</p>}
                      </div>
                    </div>

                    {/* Email & College/Company Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Email Address *
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                          <input
                            type="email"
                            value={formData.email}
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                            placeholder="name@organization.com"
                            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        {errors.email && <p className="text-[11px] text-rose-400 mt-1">{errors.email}</p>}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Company / College Name *
                        </label>
                        <div className="relative">
                          <Building2 className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                          <input
                            type="text"
                            value={formData.organization}
                            onChange={(e) => setFormData({ ...formData, organization: e.target.value })}
                            placeholder="e.g. Apex Institute of Management"
                            className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        {errors.organization && (
                          <p className="text-[11px] text-rose-400 mt-1">{errors.organization}</p>
                        )}
                      </div>
                    </div>

                    {/* Service Selection Dropdown */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Service Interested In
                      </label>
                      <select
                        value={formData.serviceId}
                        onChange={(e) => {
                          const val = e.target.value as ServiceId;
                          setFormData({ ...formData, serviceId: val });
                          onServiceChange(val);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
                      >
                        {sourceServices.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title} ({s.category})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Message */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Requirements or Specific Goals
                      </label>
                      <textarea
                        rows={3}
                        value={formData.message}
                        onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                        placeholder="Tell us about your requirements (e.g. AI Chatbots for student admission counseling, biometric ERP attendance, custom software, or desired launch timeline)..."
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    {/* Consent Checkbox (DPDP Act 2023 Sec. 6 Affirmative Opt-In) */}
                    <div>
                      <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.consent}
                          onChange={(e) => setFormData({ ...formData, consent: e.target.checked })}
                          data-testid="enquiry-consent-checkbox"
                          className="mt-0.5 rounded border-slate-700 text-emerald-500 focus:ring-emerald-500"
                        />
                        <span>
                          I explicitly consent to Dhanexa Technologies Pvt. Ltd. processing my enquiry details to contact me via call, email, or WhatsApp in accordance with the{' '}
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
                          . I can withdraw consent at any time.
                        </span>
                      </label>
                      {errors.consent && <p className="text-[11px] text-rose-400 mt-1">{errors.consent}</p>}
                    </div>

                    {errors.form && (
                      <p className="text-xs text-rose-400 bg-rose-950/50 border border-rose-500/40 rounded-lg px-3 py-2">
                        {errors.form}
                      </p>
                    )}

                    {/* Submit Button */}
                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        <Send className="w-4 h-4" />
                        <span>{isSubmitting ? 'Submitting Enquiry...' : 'Submit Project Enquiry'}</span>
                      </button>
                    </div>
                  </form>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
