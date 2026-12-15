import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  X,
  CheckCircle2,
  Building2,
  User,
  Phone,
  Mail,
  ArrowRight,
  MessageSquare,
  Layers,
  Download
} from 'lucide-react';
import {
  validateLeadForm,
  LeadFormInput,
  cleanPhoneNumber,
  sanitizePhoneInput,
} from '../utils/leadValidation.ts';
import {
  getCaseConsultationConfig,
  getServiceConsultationConfig,
} from '../utils/caseConsultationConfig.ts';
import { SERVICES_DATA } from '../data/servicesData.ts';
import { CaseStudy, EnquirySubmission, ServiceDetail, ServiceId, SiteSettings } from '../types/index.ts';
import { formatCalendarDate, getLocalDateInputValue } from '../utils/dateTimeSort.ts';
import { buildConsentMetadata } from '../utils/dpdpCompliance.ts';

interface DemoRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDemoSubmitted: (
    submission: EnquirySubmission
  ) => Promise<{ synced: boolean; error?: string } | void> | void;
  caseStudy?: CaseStudy | null;
  services?: ServiceDetail[];
  siteSettings?: SiteSettings;
  defaultServiceId?: ServiceId;
  onOpenPrivacyNotice?: () => void;
}

export const DemoRequestModal: React.FC<DemoRequestModalProps> = ({
  isOpen,
  onClose,
  onDemoSubmitted,
  caseStudy = null,
  services,
  siteSettings,
  defaultServiceId = 'college-erp',
  onOpenPrivacyNotice,
}) => {
  const availableServices = useMemo(() => {
    const list = (services && services.length > 0 ? services : SERVICES_DATA).filter(
      (s) => s.published !== false && !s.deletedAt
    );
    return list.length > 0 ? list : SERVICES_DATA;
  }, [services]);

  const [selectedServiceId, setSelectedServiceId] = useState<ServiceId>(
    caseStudy ? caseStudy.serviceId : defaultServiceId
  );

  const selectedServiceObj = useMemo(
    () => availableServices.find((s) => s.id === selectedServiceId) || null,
    [availableServices, selectedServiceId]
  );

  const config = useMemo(() => {
    if (caseStudy) {
      return getCaseConsultationConfig(caseStudy);
    }
    return getServiceConsultationConfig(selectedServiceId, selectedServiceObj);
  }, [caseStudy, selectedServiceId, selectedServiceObj]);

  const buildInitialFormData = (): LeadFormInput => ({
    name: '',
    phone: '',
    email: '',
    organization: '',
    serviceId: config.serviceId,
    institutionType: config.defaultCategoryValue,
    projectScale: config.defaultScaleValue,
    preferredDate: '',
    preferredTime: '11:30 AM - 12:30 PM',
    message: config.defaultMessage,
    consent: false,
    type: 'demo_request',
    caseStudyTitle: config.caseStudyTitle,
  });

  const [formData, setFormData] = useState<LeadFormInput>(buildInitialFormData);
  const [websiteHp, setWebsiteHp] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submittedTicket, setSubmittedTicket] = useState<EnquirySubmission | null>(null);
  const [syncResult, setSyncResult] = useState<{ synced: boolean; error?: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset form fields and state whenever the modal opens or target case study / default service changes
  useEffect(() => {
    if (isOpen) {
      const nextServiceId = caseStudy ? caseStudy.serviceId : defaultServiceId;
      setSelectedServiceId(nextServiceId);
      const nextConfig = caseStudy
        ? getCaseConsultationConfig(caseStudy)
        : getServiceConsultationConfig(
            nextServiceId,
            availableServices.find((s) => s.id === nextServiceId) || null
          );

      setFormData({
        name: '',
        phone: '',
        email: '',
        organization: '',
        serviceId: nextConfig.serviceId,
        institutionType: nextConfig.defaultCategoryValue,
        projectScale: nextConfig.defaultScaleValue,
        preferredDate: '',
        preferredTime: '11:30 AM - 12:30 PM',
        message: nextConfig.defaultMessage,
        consent: false,
        type: 'demo_request',
        caseStudyTitle: nextConfig.caseStudyTitle,
      });
      setWebsiteHp('');
      setErrors({});
      setSubmittedTicket(null);
      setSyncResult(null);
      setIsSubmitting(false);
    }
  }, [isOpen, caseStudy, defaultServiceId, availableServices]);

  const handleServiceTrackChange = (nextId: ServiceId) => {
    setSelectedServiceId(nextId);
    const nextService = availableServices.find((s) => s.id === nextId) || null;
    const nextConfig = getServiceConsultationConfig(nextId, nextService);
    setFormData((prev) => ({
      ...prev,
      serviceId: nextConfig.serviceId,
      institutionType: nextConfig.defaultCategoryValue,
      projectScale: nextConfig.defaultScaleValue,
      message: nextConfig.defaultMessage,
    }));
  };

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateLeadForm(formData);

    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    const consentMeta = buildConsentMetadata('Consultation & ERP/Solution Demo Scheduling');
    const ticketId = `${config.ticketPrefix}-${Math.floor(100000 + Math.random() * 900000)}`;
    const submission: EnquirySubmission = {
      id: ticketId,
      createdAt: new Date().toISOString(),
      name: formData.name.trim(),
      phone: cleanPhoneNumber(formData.phone),
      email: formData.email.trim(),
      organization: formData.organization.trim(),
      serviceId: config.serviceId,
      serviceName: config.serviceName,
      message: formData.message?.trim() || config.defaultMessage,
      status: 'new',
      type: 'demo_request',
      preferredDate: formData.preferredDate,
      preferredTime: formData.preferredTime,
      institutionType: formData.institutionType,
      projectScale: formData.projectScale,
      caseStudyId: config.caseStudyId,
      caseStudyTitle: config.caseStudyTitle,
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
            preferredDate: submission.preferredDate,
            preferredTime: submission.preferredTime,
            institutionType: submission.institutionType,
            projectScale: submission.projectScale,
            ...(submission.caseStudyId ? { caseStudyId: submission.caseStudyId } : {}),
            ...(submission.caseStudyTitle ? { caseStudyTitle: submission.caseStudyTitle } : {}),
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

      const res = await onDemoSubmitted(submission);
      if (res && typeof res.synced === 'boolean') {
        setSyncResult(res);
      } else {
        setSyncResult({ synced: true });
      }
      setSubmittedTicket(submission);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setSubmittedTicket(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="case-consultation-modal-title"
      data-testid="consultation-modal"
      data-service-id={config.serviceId}
      data-case-id={config.caseStudyId || 'default'}
    >
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto overscroll-contain shadow-2xl p-4 sm:p-7 relative">
        <button
          onClick={onClose}
          className="absolute top-3.5 right-3.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          aria-label="Close Consultation Modal"
        >
          <X className="w-5 h-5" />
        </button>

        {submittedTicket ? (
          /* Confirmation State */
          <div className="text-center py-6">
            <div className="w-14 h-14 bg-emerald-500/20 border border-emerald-500/40 rounded-full flex items-center justify-center mx-auto text-emerald-400">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="mt-4 text-xs font-semibold uppercase text-emerald-400">
              {config.confirmationBadge}
            </div>

            <h3 className="text-2xl font-bold text-white mt-1">
              {config.confirmationTitle}
            </h3>

            <p className="mt-2 text-xs sm:text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
              Thank you, <strong className="text-white">{submittedTicket.name}</strong>. Our senior solutions engineer from Bhubaneswar will conduct the consultation for{' '}
              <strong className="text-emerald-400">
                {submittedTicket.caseStudyTitle
                  ? config.confirmationServiceSummary
                  : submittedTicket.serviceName}
              </strong>{' '}
              with <strong className="text-white">{submittedTicket.organization}</strong>.
            </p>

            <div className="mt-6 p-4 rounded-xl bg-slate-950 border border-slate-800 text-left text-xs space-y-2">
              <div className="flex justify-between border-b border-slate-800 pb-1.5">
                <span className="text-slate-400">Reference Ticket ID:</span>
                <span className="font-mono text-emerald-400 font-bold">{submittedTicket.id}</span>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-1.5">
                <span className="text-slate-400">Solution Track:</span>
                <span className="text-slate-200 font-medium">{submittedTicket.serviceName}</span>
              </div>
              {submittedTicket.projectScale && (
                <div className="flex justify-between border-b border-slate-800 pb-1.5">
                  <span className="text-slate-400">Scope / Scale:</span>
                  <span className="text-slate-200 font-medium">{submittedTicket.projectScale}</span>
                </div>
              )}
              <div className="flex justify-between border-b border-slate-800 pb-1.5">
                <span className="text-slate-400">Scheduled Date:</span>
                <span className="text-slate-200 font-medium">
                  {formatCalendarDate(submittedTicket.preferredDate)}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-1.5">
                <span className="text-slate-400">Time Slot:</span>
                <span className="text-slate-200 font-medium">{submittedTicket.preferredTime}</span>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-1.5">
                <span className="text-slate-400">Confirmation Sent To:</span>
                <span className="text-slate-200 font-medium">{submittedTicket.email}</span>
              </div>
              <div className="flex justify-between pt-0.5">
                <span className="text-slate-400">Backend Sync:</span>
                <span
                  data-testid="demo-sync-status"
                  className={syncResult?.synced !== false ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}
                >
                  {syncResult?.synced !== false ? 'Synced to Dhanexa Cloud' : 'Saved Locally · Retry Pending'}
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  const { downloadProjectBriefPdf } = await import('../utils/pdfGenerator.ts');
                  downloadProjectBriefPdf(submittedTicket);
                }}
                data-testid="download-demo-brief-pdf"
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Download className="w-4 h-4 text-emerald-400" />
                <span>Download Brief (.pdf)</span>
              </button>

              <a
                href={`https://wa.me/918280116812?text=${encodeURIComponent(
                  `Hello Dhanexa Team, I have scheduled a ${config.whatsappContextLabel} with reference ID ${submittedTicket.id} for ${submittedTicket.organization}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Instant WhatsApp Sync</span>
              </a>

              <button
                onClick={handleReset}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Close &amp; Return
              </button>
            </div>
          </div>
        ) : (
          /* Form State */
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase text-emerald-400 pr-8">
              <Calendar className="w-4 h-4 shrink-0" />
              <span>{config.badgeCategory}</span>
              <span aria-hidden="true">·</span>
              <span>{config.badgeMode}</span>
            </div>

            <h3 id="case-consultation-modal-title" className="text-xl sm:text-2xl font-bold text-white mt-1">
              {config.modalTitle}
            </h3>

            {config.caseStudyTitle && (
              <div className="mt-1.5 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-300 flex items-center gap-2">
                <Layers className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>
                  Case Reference: <strong className="text-white">{config.caseStudyTitle}</strong>
                </span>
              </div>
            )}

            <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
              {config.modalSubtitle}
            </p>

            {siteSettings?.bookingsPaused ? (
              <div
                data-testid="demo-bookings-paused-notice"
                className="mt-5 p-5 rounded-xl bg-amber-950/40 border border-amber-800/50 text-amber-200 space-y-3"
              >
                <div className="text-sm font-bold">
                  Online Demo Scheduling Temporarily Paused
                </div>
                <p className="text-xs leading-relaxed">
                  {siteSettings.bookingsPausedMessage ||
                    'Our solutions engineers are currently conducting scheduled campus rollouts. Please reach out directly via WhatsApp or phone for immediate priority scheduling.'}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href={`https://wa.me/${(siteSettings.whatsappNumber || '918280116812').replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
                  >
                    Chat on WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg border border-slate-700 bg-slate-900 text-slate-200 font-semibold text-xs cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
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
              {/* Service Selector (Available whenever not locked to a specific portfolio case study) */}
              {!caseStudy && (
                <div>
                  <label htmlFor="demo-service-select" className="block text-xs font-semibold text-slate-300 mb-1">
                    Select Dhanexa Service / Solution Track *
                  </label>
                  <select
                    id="demo-service-select"
                    data-testid="demo-service-select"
                    value={selectedServiceId}
                    onChange={(e) => handleServiceTrackChange(e.target.value as ServiceId)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-emerald-500/40 text-sm text-white font-medium focus:outline-none focus:border-emerald-400"
                  >
                    {availableServices.map((svc) => (
                      <option key={svc.id} value={svc.id}>
                        {svc.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Organization / Institution / Brand Name */}
              <div>
                <label htmlFor="consultation-org" className="block text-xs font-semibold text-slate-300 mb-1">
                  {config.organizationLabel}
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    id="consultation-org"
                    type="text"
                    value={formData.organization}
                    onChange={(e) => setFormData({ ...formData, organization: e.target.value })}
                    placeholder={config.organizationPlaceholder}
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                {errors.organization && (
                  <p className="text-[11px] text-rose-400 mt-1">{errors.organization}</p>
                )}
              </div>

              {/* Category Type & Scale Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="consultation-category" className="block text-xs font-semibold text-slate-300 mb-1">
                    {config.categoryFieldLabel}
                  </label>
                  <select
                    id="consultation-category"
                    value={formData.institutionType}
                    onChange={(e) => setFormData({ ...formData, institutionType: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    {config.categoryOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="consultation-scale" className="block text-xs font-semibold text-slate-300 mb-1">
                    {config.scaleFieldLabel}
                  </label>
                  <select
                    id="consultation-scale"
                    value={formData.projectScale}
                    onChange={(e) => setFormData({ ...formData, projectScale: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    {config.scaleOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Name & Phone Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="consultation-name" className="block text-xs font-semibold text-slate-300 mb-1">
                    Your Full Name *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                    <input
                      id="consultation-name"
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder={config.namePlaceholder}
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  {errors.name && <p className="text-[11px] text-rose-400 mt-1">{errors.name}</p>}
                </div>

                <div>
                  <label htmlFor="consultation-phone" className="block text-xs font-semibold text-slate-300 mb-1">
                    WhatsApp / Phone Number *
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                    <input
                      id="consultation-phone"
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
                      placeholder="10-digit number e.g. 9439012345"
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  {errors.phone && <p className="text-[11px] text-rose-400 mt-1">{errors.phone}</p>}
                </div>
              </div>

              {/* Email & Preferred Date/Time */}
              <div>
                <label htmlFor="consultation-email" className="block text-xs font-semibold text-slate-300 mb-1">
                  Official Email Address *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    id="consultation-email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder={config.emailPlaceholder}
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                {errors.email && <p className="text-[11px] text-rose-400 mt-1">{errors.email}</p>}
              </div>

              {/* Preferred Date & Time Slot */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="consultation-date" className="block text-xs font-semibold text-slate-300 mb-1">
                    {config.dateLabel}
                  </label>
                  <input
                    id="consultation-date"
                    type="date"
                    min={getLocalDateInputValue()}
                    value={formData.preferredDate}
                    onChange={(e) => setFormData({ ...formData, preferredDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                  {errors.preferredDate && (
                    <p className="text-[11px] text-rose-400 mt-1">{errors.preferredDate}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="consultation-time" className="block text-xs font-semibold text-slate-300 mb-1">
                    Preferred Time Slot
                  </label>
                  <select
                    id="consultation-time"
                    value={formData.preferredTime}
                    onChange={(e) => setFormData({ ...formData, preferredTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="10:00 AM - 11:00 AM">10:00 AM - 11:00 AM (Morning)</option>
                    <option value="11:30 AM - 12:30 PM">11:30 AM - 12:30 PM (Midday)</option>
                    <option value="02:30 PM - 03:30 PM">02:30 PM - 03:30 PM (Afternoon)</option>
                    <option value="04:30 PM - 05:30 PM">04:30 PM - 05:30 PM (Evening)</option>
                  </select>
                </div>
              </div>

              {/* Tailored Requirements Notes */}
              <div>
                <label htmlFor="consultation-message" className="block text-xs font-semibold text-slate-300 mb-1">
                  {config.messageLabel}
                </label>
                <textarea
                  id="consultation-message"
                  rows={2}
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  placeholder={config.messagePlaceholder}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Consent (DPDP Act 2023 Sec. 6 Affirmative Opt-In) */}
              <div className="pt-1">
                <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.consent}
                    onChange={(e) => setFormData({ ...formData, consent: e.target.checked })}
                    data-testid="demo-consent-checkbox"
                    className="mt-0.5 rounded border-slate-700 text-emerald-500 focus:ring-emerald-500"
                  />
                  <span>
                    I explicitly consent to Dhanexa Technologies Pvt. Ltd. processing my contact details to coordinate this consultation via phone, email, or WhatsApp in accordance with the{' '}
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
                    . I may withdraw consent at any time.
                  </span>
                </label>
                {errors.consent && <p className="text-[11px] text-rose-400 mt-1">{errors.consent}</p>}
              </div>

              {errors.form && (
                <p className="text-xs text-rose-400 bg-rose-950/50 border border-rose-500/40 rounded-lg px-3 py-2">
                  {errors.form}
                </p>
              )}

              {/* Submit CTA */}
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{isSubmitting ? config.submittingButtonLabel : config.submitButtonLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
