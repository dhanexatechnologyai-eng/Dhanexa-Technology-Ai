import React from 'react';
import {
  GraduationCap,
  Sparkles,
  Phone,
  Mail,
  MapPin,
  MessageSquare,
  ShieldCheck,
  UserCheck,
  Heart
} from 'lucide-react';
import { SERVICES_DATA } from '../data/servicesData.ts';
import { DEFAULT_SITE_SETTINGS } from '../lib/adminService.ts';
import { ServiceDetail, ServiceId, SiteSettings } from '../types/index.ts';
import { toSafeMediaUrl } from '../utils/securityUtils.ts';

interface FooterProps {
  services?: ServiceDetail[];
  siteSettings?: SiteSettings;
  onNavigate: (sectionId: string) => void;
  onSelectService: (serviceId: ServiceId) => void;
  onRequestDemo: () => void;
  onOpenAdminLeads: () => void;
  onOpenEmployeePortal?: () => void;
  onOpenPrivacyLegal?: (tab: 'privacy' | 'rights' | 'terms') => void;
  onOpenConsentBanner?: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  services,
  siteSettings,
  onNavigate,
  onSelectService,
  onRequestDemo,
  onOpenAdminLeads,
  onOpenEmployeePortal,
  onOpenPrivacyLegal,
  onOpenConsentBanner,
}) => {
  const sourceServices = (services && services.length > 0 ? services : SERVICES_DATA).filter(
    (s) => s.published !== false && !s.deletedAt
  );
  const cfg = siteSettings || DEFAULT_SITE_SETTINGS;
  const waDigits = (cfg.whatsappNumber || '918280116812').replace(/\D/g, '');
  const telPrimary = (cfg.primaryPhone || '+91 82801 16812').replace(/[^+\d]/g, '');

  return (
    <footer className="bg-slate-950 border-t border-slate-800 text-slate-400 text-xs pt-16 pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-12 border-b border-slate-800/80">
          {/* Brand & Overview */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl overflow-hidden bg-white shadow-md flex items-center justify-center p-0.5 border border-slate-700 shrink-0">
                <img
                  src={toSafeMediaUrl(cfg.logoUrl) || '/assets/logo.png'}
                  alt={`${cfg.siteName} Official Logo`}
                  width={36}
                  height={36}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <span className="font-extrabold text-base tracking-tight text-white">
                  {cfg.siteName}
                </span>
                <p className="text-[11px] text-slate-400 font-medium -mt-0.5">
                  {cfg.tagline}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed max-w-sm">
              {cfg.footerText}
            </p>

            <div className="pt-2 flex items-center gap-3">
              <a
                href={`https://wa.me/${waDigits}?text=Hello%20Dhanexa%20Technologies,%20I%20am%20interested%20in%20your%20services`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20 font-semibold transition-colors flex items-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>WhatsApp Helpline</span>
              </a>

              <a
                href={`tel:${telPrimary}`}
                className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white transition-colors flex items-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5 text-indigo-400" />
                <span>{cfg.primaryPhone}</span>
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <div className="font-bold text-white text-xs uppercase tracking-wider mb-3">
              Solutions &amp; Demos
            </div>
            <ul className="space-y-2">
              <li>
                <a
                  href="#erp-demo"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('erp-demo');
                  }}
                  className="hover:text-emerald-400 transition-colors text-left inline-block"
                >
                  College ERP Attendance Demo
                </a>
              </li>
              <li>
                <a
                  href="#shristi-ai"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('shristi-ai');
                  }}
                  className="hover:text-emerald-400 transition-colors text-left inline-block"
                >
                  ShristiAI Multilingual Sandbox
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onRequestDemo}
                  className="hover:text-emerald-400 transition-colors text-left cursor-pointer"
                >
                  Schedule Campus Consultation
                </button>
              </li>
              <li>
                <a
                  href="#portfolio"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('portfolio');
                  }}
                  className="hover:text-emerald-400 transition-colors text-left inline-block"
                >
                  Regional Case Studies
                </a>
              </li>
              {onOpenConsentBanner && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenConsentBanner}
                    data-testid="footer-consent-preferences-btn"
                    className="hover:text-emerald-400 transition-colors text-left cursor-pointer"
                  >
                    Privacy Consent (DPDP Act)
                  </button>
                </li>
              )}
              <li>
                <button
                  onClick={onOpenAdminLeads}
                  className="text-indigo-400 hover:text-indigo-300 transition-colors text-left flex items-center gap-1 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Admin Portal (/admin)</span>
                </button>
              </li>
              {onOpenEmployeePortal && (
                <li>
                  <button
                    onClick={onOpenEmployeePortal}
                    className="text-blue-400 hover:text-blue-300 transition-colors text-left flex items-center gap-1 cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Employee Portal (/employee)</span>
                  </button>
                </li>
              )}
            </ul>
          </div>

          {/* Core Services Catalog */}
          <div>
            <div className="font-bold text-white text-xs uppercase tracking-wider mb-3">
              Our Core Verticals
            </div>
            <ul className="space-y-2">
              {sourceServices.slice(0, 6).map((service) => (
                <li key={service.id}>
                  <button
                    onClick={() => {
                      onSelectService(service.id);
                      onNavigate('services');
                    }}
                    className="hover:text-emerald-400 transition-colors text-left truncate max-w-[180px]"
                    title={service.title}
                  >
                    {service.title}
                  </button>
                </li>
              ))}
              <li>
                <a
                  href="#services"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('services');
                  }}
                  className="text-emerald-400 hover:underline text-left font-medium inline-block"
                >
                  View All Services &rarr;
                </a>
              </li>
            </ul>
          </div>

          {/* Headquarters & Official Contact Details */}
          <div className="space-y-4">
            {/* CALL US */}
            <div>
              <div className="flex items-center gap-1.5 font-bold text-white text-xs uppercase tracking-wider mb-2">
                <Phone className="w-3.5 h-3.5 text-emerald-400" />
                <span>Call Us</span>
              </div>
              <div className="space-y-1.5 text-xs">
                <div>
                  <a
                    href={`tel:${telPrimary}`}
                    className="text-slate-300 hover:text-emerald-400 transition-colors inline-flex items-center gap-1.5 font-medium"
                    title={`Call ${cfg.primaryPhone}`}
                  >
                    <span>{cfg.primaryPhone}</span>
                  </a>
                </div>
              </div>
            </div>

            {/* EMAIL */}
            <div>
              <div className="flex items-center gap-1.5 font-bold text-white text-xs uppercase tracking-wider mb-2">
                <Mail className="w-3.5 h-3.5 text-indigo-400" />
                <span>Email</span>
              </div>
              <div className="text-xs">
                <a
                  href={`mailto:${cfg.email}`}
                  className="text-slate-300 hover:text-emerald-400 transition-colors break-all font-medium inline-block"
                  title={`Send email to ${cfg.email}`}
                >
                  {cfg.email}
                </a>
              </div>
            </div>

            {/* VISIT US */}
            <div>
              <div className="flex items-center gap-1.5 font-bold text-white text-xs uppercase tracking-wider mb-2">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                <span>Visit Us</span>
              </div>
              <p className="text-slate-300 leading-relaxed text-xs">
                {cfg.address}
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Credits & Copyright */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div>
            &copy; {new Date().getFullYear()} Dhanexa Technologies Pvt. Ltd. All rights reserved.
          </div>

          <div className="flex items-center gap-1 text-slate-400">
            <span>Engineered with pride in</span>
            <span className="text-emerald-400 font-semibold">Bhubaneswar, Odisha</span>
            <span>for the world</span>
          </div>

          <div className="flex items-center gap-4 text-slate-400">
            <button
              type="button"
              onClick={() => onOpenPrivacyLegal?.('privacy')}
              data-testid="footer-privacy-policy-btn"
              className="hover:text-emerald-400 transition-colors cursor-pointer"
            >
              Privacy Policy
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => onOpenPrivacyLegal?.('terms')}
              data-testid="footer-terms-btn"
              className="hover:text-emerald-400 transition-colors cursor-pointer"
            >
              Terms of Service
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => onOpenPrivacyLegal?.('rights')}
              data-testid="footer-dpdp-rights-btn"
              className="hover:text-emerald-400 transition-colors cursor-pointer"
            >
              Data Rights &amp; Grievance
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
