import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Phone,
  MessageSquare,
  Menu,
  X,
  ShieldCheck,
  Calendar,
  Sun,
  Moon,
  LogIn,
  LogOut,
  User as UserIcon,
  Settings,
  Clock,
  Megaphone
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { DEFAULT_SITE_SETTINGS } from '../lib/adminService.ts';
import { SiteSettings } from '../types/index.ts';
import { resolveNavbarRoleLayout } from '../utils/navbarRoleLogic.ts';
import {
  NavIndicatorMetrics,
  computeNavIndicatorMetrics,
  isNavbarScrolled,
} from '../utils/navIndicatorLogic.ts';
import { toSafeMediaUrl } from '../utils/securityUtils.ts';

interface NavbarProps {
  siteSettings?: SiteSettings;
  activeSection: string;
  onNavigate: (sectionId: string) => void;
  onRequestDemo: () => void;
  onOpenAdminConsole: () => void;
  onOpenEmployeePortal?: () => void;
  onOpenUserHistory: () => void;
  onOpenSettings: () => void;
  onOpenAccount: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  leadCount: number;
  userActivityCount?: number;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  siteSettings,
  activeSection,
  onNavigate,
  onRequestDemo,
  onOpenAdminConsole,
  onOpenEmployeePortal,
  onOpenUserHistory,
  onOpenSettings,
  onOpenAccount,
  onOpenAuth,
  leadCount,
  userActivityCount = 0,
  theme = 'dark',
  onToggleTheme,
}) => {
  const {
    user,
    userProfile,
    isAdmin,
    adminRole,
    isEmployee,
    employeeProfile,
    bootstrapNeeded,
    logout,
  } = useAuth();
  const roleLayout = resolveNavbarRoleLayout({
    isAuthenticated: Boolean(user),
    isAdmin,
    adminRole,
    isEmployee,
    bootstrapNeeded,
  });
  const { isEmployeeStaffOnly, isStaffOrAdmin } = roleLayout;
  const cfg = siteSettings || DEFAULT_SITE_SETTINGS;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [isScrolled, setIsScrolled] = useState(() =>
    typeof window !== 'undefined' ? isNavbarScrolled(window.scrollY) : false
  );

  const activeBanner =
    cfg.announcementBanner?.enabled && cfg.announcementBanner.message?.trim()
      ? cfg.announcementBanner
      : null;

  const navItems = [
    { id: 'hero', label: 'Home', shortLabel: 'Home' },
    { id: 'shristi-ai', label: 'ShristiAI', shortLabel: 'ShristiAI' },
    { id: 'erp-demo', label: 'College ERP', shortLabel: 'ERP' },
    { id: 'services', label: 'Services', shortLabel: 'Services' },
    { id: 'about', label: 'About Us', shortLabel: 'About' },
    { id: 'portfolio', label: 'Case Studies', shortLabel: 'Cases' },
    { id: 'faq', label: 'FAQ', shortLabel: 'FAQ' },
    { id: 'enquiry', label: 'Enquiry', shortLabel: 'Enquiry' },
  ];

  const navRailRef = useRef<HTMLElement | null>(null);
  const navButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const indicatorInitializedRef = useRef(false);
  const [navIndicator, setNavIndicator] = useState<NavIndicatorMetrics>({
    left: 0,
    width: 0,
    visible: false,
  });
  const [indicatorMotionEnabled, setIndicatorMotionEnabled] = useState(false);

  const syncNavIndicator = useCallback(() => {
    const railEl = navRailRef.current;
    const activeBtn = navButtonRefs.current[activeSection];
    if (!railEl || !activeBtn) {
      setNavIndicator((prev) => (prev.visible ? { left: 0, width: 0, visible: false } : prev));
      return;
    }

    const next = computeNavIndicatorMetrics(
      railEl.getBoundingClientRect(),
      activeBtn.getBoundingClientRect(),
      railEl.clientLeft
    );

    setNavIndicator((prev) => {
      if (
        prev.visible === next.visible &&
        prev.left === next.left &&
        prev.width === next.width
      ) {
        return prev;
      }
      return next;
    });

    if (next.visible && !indicatorInitializedRef.current) {
      indicatorInitializedRef.current = true;
      window.requestAnimationFrame(() => setIndicatorMotionEnabled(true));
    }
  }, [activeSection]);

  useLayoutEffect(() => {
    syncNavIndicator();
  }, [syncNavIndicator]);

  useEffect(() => {
    const railEl = navRailRef.current;
    let resizeObserver: ResizeObserver | null = null;

    if (railEl && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => syncNavIndicator());
      resizeObserver.observe(railEl);
    }

    window.addEventListener('resize', syncNavIndicator);
    document.fonts?.ready?.then(() => syncNavIndicator()).catch(() => undefined);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', syncNavIndicator);
    };
  }, [syncNavIndicator]);

  useEffect(() => {
    const handleScroll = () => {
      const scrolled = isNavbarScrolled(window.scrollY);
      setIsScrolled((prev) => (prev === scrolled ? prev : scrolled));
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleNavClick = (id: string) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  return (
    <header
      data-testid="site-navbar-header"
      data-scrolled={isScrolled ? 'true' : 'false'}
      className={`sticky top-0 z-40 dhanexa-navbar-glass bg-slate-950/70 backdrop-blur-[16px] border-b transition-[background-color,border-color,box-shadow] duration-300 ${
        isScrolled
          ? 'dhanexa-navbar-glass--scrolled border-emerald-500/35'
          : 'border-emerald-900/20'
      }`}
    >
      {/* Live Admin Broadcast Announcement Banner (Firebase Real-Time) */}
      {activeBanner && !bannerDismissed && (
        <div
          data-testid="live-announcement-banner"
          className={`border-b px-4 py-2 text-xs ${
            activeBanner.variant === 'alert'
              ? 'bg-amber-950/80 border-amber-800/60 text-amber-200'
              : activeBanner.variant === 'info'
              ? 'bg-indigo-950/80 border-indigo-800/60 text-indigo-200'
              : 'bg-emerald-950/80 border-emerald-800/60 text-emerald-200'
          }`}
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Megaphone className="w-3.5 h-3.5 shrink-0" />
              <span className="font-medium truncate sm:whitespace-normal">
                {activeBanner.message}
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {activeBanner.ctaLabel && activeBanner.ctaSection && (
                <button
                  type="button"
                  onClick={() => handleNavClick(activeBanner.ctaSection!)}
                  className="font-bold underline underline-offset-2 hover:opacity-80 cursor-pointer whitespace-nowrap"
                >
                  {activeBanner.ctaLabel} →
                </button>
              )}
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Dismiss announcement"
                className="p-2 -mr-1.5 rounded-lg hover:bg-slate-800/40 cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Regional Trust Strip */}
      <div className="bg-gradient-to-r from-emerald-950/80 via-slate-900 to-indigo-950/80 border-b border-slate-800 text-[11px] sm:text-xs py-1.5 px-3 sm:px-4 text-slate-300">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="hidden sm:flex items-center gap-2 min-w-0">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="font-medium text-slate-200 truncate">Headquarter at O-Hub, SEZ, Patia, Bhubaneswar, Odisha</span>
            <span className="text-slate-500 hidden lg:inline">·</span>
            <span className="hidden lg:inline text-slate-400">Powering Higher Education &amp; Multilingual AI</span>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 w-full sm:w-auto">
            <a
              href="tel:+918280116812"
              className="flex items-center gap-1.5 text-slate-300 hover:text-emerald-400 transition-colors whitespace-nowrap"
              aria-label="Direct Phone Line"
            >
              <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>+91 82801 16812</span>
            </a>
            <span className="text-slate-700 hidden sm:inline">|</span>
            <a
              href="https://wa.me/918280116812?text=Hello%20Dhanexa%20Technologies,%20I%20am%20interested%20in%20College%20ERP%20and%20software%20solutions"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 font-medium transition-colors whitespace-nowrap"
              aria-label="WhatsApp Us"
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span>WhatsApp Helpline</span>
            </a>
          </div>
        </div>
      </div>

      {/* Main Nav Container */}
      <div className="max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-5 xl:px-6">
        <div className="flex items-center justify-between gap-2 xl:gap-3 2xl:gap-4 h-16 sm:h-[72px] xl:h-[76px]">
          {/* Logo & Identity */}
          <button
            onClick={() => handleNavClick('hero')}
            className="flex items-center gap-2 sm:gap-2.5 text-left focus:outline-none group cursor-pointer flex-1 md:flex-none md:shrink-0 min-w-0"
            aria-label="Dhanexa Technologies Homepage"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 xl:w-10 xl:h-10 rounded-xl overflow-hidden bg-white shadow-lg shadow-emerald-500/10 group-hover:scale-105 transition-transform flex items-center justify-center p-0.5 border border-slate-700 shrink-0">
              <img
                src={toSafeMediaUrl(cfg.logoUrl) || '/assets/logo.png'}
                alt={`${cfg.siteName} Official Logo`}
                width={40}
                height={40}
                decoding="async"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center min-w-0">
                <span className="font-extrabold text-[14px] sm:text-[15.5px] xl:text-[16px] 2xl:text-[17px] tracking-tight text-white leading-snug truncate block">
                  {cfg.siteName}
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-slate-300 font-medium mt-0.5 flex items-center gap-1 sm:gap-1.5 whitespace-nowrap truncate">
                <span className="text-emerald-400 font-semibold">Odisha AI</span>
                <span className="text-slate-500 font-bold">&bull;</span>
                <span className="text-emerald-300 font-medium">ShristiAI</span>
              </p>
            </div>
          </button>

          {/* Desktop Navigation Links — Refined Floating Glass Dock with Gliding Active Indicator */}
          <nav
            ref={navRailRef}
            aria-label="Primary Navigation"
            data-testid="desktop-primary-nav"
            className="relative hidden lg:flex items-center gap-0.5 min-[1440px]:gap-1 min-[1680px]:gap-1.5 p-1.5 rounded-2xl dhanexa-nav-rail shrink-0"
          >
            {/* Subtle Architectural Top Specular Accent Line */}
            <span aria-hidden="true" className="dhanexa-nav-top-accent" />

            {/* Smooth Gliding Active Indicator Capsule */}
            {navIndicator.visible && (
              <span
                aria-hidden="true"
                data-testid="desktop-nav-active-indicator"
                className={`dhanexa-nav-indicator ${
                  indicatorMotionEnabled ? 'dhanexa-nav-indicator-animated' : ''
                }`}
                style={{
                  width: `${navIndicator.width}px`,
                  transform: `translate3d(${navIndicator.left}px, 0, 0)`,
                }}
              >
                <span className="dhanexa-nav-indicator-bar" />
              </span>
            )}

            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    navButtonRefs.current[item.id] = el;
                  }}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`dhanexa-nav-link relative z-10 px-2 xl:px-2.5 2xl:px-3 min-[1680px]:px-3.5 py-2 text-[13.5px] xl:text-[14.5px] min-[1440px]:text-[15px] 2xl:text-[15.5px] min-[1680px]:text-[16px] font-semibold leading-none rounded-xl cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                    isActive
                      ? navIndicator.visible
                        ? 'dhanexa-nav-link-active'
                        : 'dhanexa-nav-link-active dhanexa-nav-link-active-fallback'
                      : ''
                  }`}
                >
                  <span className="min-[1366px]:hidden">{item.shortLabel}</span>
                  <span className="hidden min-[1366px]:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Desktop & Tablet Action CTAs — Compact, Role-Aware, Zero Overlap */}
          <div
            data-testid="navbar-desktop-actions"
            className="hidden md:flex items-center gap-1.5 xl:gap-2 shrink-0"
          >
            {/* Light / Dark Theme Toggle Icon Button */}
            <button
              type="button"
              onClick={onToggleTheme}
              className={`group flex items-center justify-center w-9 h-9 rounded-xl border transition-all duration-300 cursor-pointer shadow-sm active:scale-95 focus:outline-none shrink-0 ${
                theme === 'light'
                  ? 'border-slate-300 bg-white hover:bg-slate-100 text-slate-800 shadow-slate-200/50'
                  : 'border-slate-700 bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white'
              }`}
              aria-label={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
              title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400 transition-transform duration-300 group-hover:rotate-45" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-600 transition-transform duration-300 group-hover:-rotate-12" />
              )}
            </button>

            {/* Authenticated Controls */}
            {roleLayout.showSettingsAndAccount ? (
              <div className="flex items-center gap-1.5 shrink-0">
                {/* My History Button (Regular Customers Only) */}
                {roleLayout.showMyHistory && (
                  <button
                    type="button"
                    onClick={onOpenUserHistory}
                    className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 text-[12.5px] xl:text-[13px] font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    title="View your saved enquiries, consultations, and applications"
                    data-testid="navbar-my-history-btn"
                  >
                    <Clock className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span className="hidden xl:inline">My History</span>
                    <span className="xl:hidden">History</span>
                    {userActivityCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-indigo-500/25 text-indigo-300 border border-indigo-500/40 font-bold text-[10px]">
                        {userActivityCount}
                      </span>
                    )}
                  </button>
                )}

                {/* Settings Button */}
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="flex items-center justify-center w-9 h-9 rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
                  title="Portal Settings"
                  aria-label="Settings"
                >
                  <Settings className="w-4 h-4 text-slate-400 hover:text-emerald-400 transition-colors" />
                </button>

                {/* User / Admin / Employee Account Modal Trigger */}
                <div className="relative pl-1 border-l border-slate-800 flex items-center shrink-0">
                  <button
                    type="button"
                    data-testid="navbar-account-btn"
                    className="w-8 h-8 rounded-full overflow-hidden border border-emerald-500/40 bg-slate-800 hover:border-emerald-400 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    title={`${isEmployeeStaffOnly ? `Employee ID · ${employeeProfile?.employeeId || 'Active'}` : isAdmin ? 'Admin Account' : isEmployee ? `Employee ID · ${employeeProfile?.employeeId || 'Active'}` : 'Signed-In Account'} (${user?.email || 'User'})`}
                    aria-label={isEmployeeStaffOnly ? 'Employee Account' : isAdmin ? 'Admin Account' : isEmployee ? 'Employee Account' : 'Signed-In Account'}
                    onClick={onOpenAccount}
                  >
                    {toSafeMediaUrl(user?.photoURL) ? (
                      <img src={toSafeMediaUrl(user?.photoURL)!} alt="Account Avatar" width={32} height={32} decoding="async" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-emerald-400 font-bold text-xs">
                        {(employeeProfile?.fullName || userProfile?.displayName || user?.email || 'U')[0].toUpperCase()}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              /* Logged Out State: Login / Register */
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="flex items-center gap-1.5 px-2.5 xl:px-3 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[12.5px] xl:text-[13px] 2xl:text-[13.5px] text-slate-200 hover:text-white font-semibold transition-all cursor-pointer shadow-sm hover:border-slate-600 whitespace-nowrap shrink-0"
                title="Sign in or register with Gmail"
              >
                <LogIn className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-emerald-400 shrink-0" />
                <span className="hidden xl:inline">Login / Register</span>
                <span className="xl:hidden">Login</span>
              </button>
            )}

            {/* Single Clean Primary Green CTA Per Role (Admin Command removed) */}
            {roleLayout.primaryAction === 'employee_admin_panel' && (
              <button
                type="button"
                onClick={onOpenAdminConsole}
                data-testid="navbar-employee-admin-panel-btn"
                className="flex items-center gap-1.5 px-3 xl:px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[12.5px] xl:text-[13px] 2xl:text-[13.5px] transition-all shadow-md shadow-emerald-500/20 active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                aria-label="Admin Panel"
                title="Open Admin Panel (/admin)"
              >
                <ShieldCheck className="w-4 h-4 text-slate-950 shrink-0" />
                <span>Admin Panel</span>
                {leadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-slate-950/20 text-slate-950 font-extrabold text-[10px] tabular-nums">
                    {leadCount}
                  </span>
                )}
              </button>
            )}

            {(roleLayout.primaryAction === 'admin_portal' ||
              roleLayout.primaryAction === 'bootstrap_admin') && (
              <button
                type="button"
                onClick={onOpenAdminConsole}
                data-testid="navbar-admin-portal-btn"
                className="flex items-center gap-1.5 px-3 xl:px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[12.5px] xl:text-[13px] 2xl:text-[13.5px] transition-all shadow-md shadow-emerald-500/20 active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                aria-label={roleLayout.primaryLabel}
                title="Open Full Admin Portal (/admin)"
              >
                <ShieldCheck className="w-4 h-4 text-slate-950 shrink-0" />
                <span>{roleLayout.primaryLabel}</span>
                {leadCount > 0 && roleLayout.primaryAction === 'admin_portal' && (
                  <span className="px-1.5 py-0.5 rounded-md bg-slate-950/20 text-slate-950 font-extrabold text-[10px] tabular-nums">
                    {leadCount}
                  </span>
                )}
              </button>
            )}

            {roleLayout.primaryAction === 'employee_portal' && (
              <button
                type="button"
                onClick={() => (onOpenEmployeePortal ? onOpenEmployeePortal() : onOpenAccount())}
                data-testid="navbar-employee-portal-btn"
                className="flex items-center gap-1.5 px-3 xl:px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[12.5px] xl:text-[13px] 2xl:text-[13.5px] transition-all shadow-md shadow-emerald-500/20 active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                aria-label="Employee Portal"
                title="Open Employee Portal (/employee)"
              >
                <Briefcase className="w-4 h-4 text-slate-950 shrink-0" />
                <span>Employee Portal</span>
              </button>
            )}

            {roleLayout.primaryAction === 'request_demo' && (
              <button
                type="button"
                onClick={onRequestDemo}
                data-testid="navbar-request-demo-btn"
                className="flex items-center gap-1.5 px-3 xl:px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[12.5px] xl:text-[13px] 2xl:text-[13.5px] transition-all shadow-md shadow-emerald-500/20 active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                aria-label="Request a Demo"
              >
                <Calendar className="w-4 h-4 text-slate-950 shrink-0" />
                <span>Request a Demo</span>
              </button>
            )}

            {/* Tablet Menu Trigger (Visible 768px–1023px where desktop nav rail is hidden) */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden flex items-center justify-center w-9 h-9 rounded-xl border border-slate-700 bg-slate-900/80 text-slate-300 hover:text-white hover:bg-slate-800 focus:outline-none cursor-pointer shrink-0"
              aria-label={mobileMenuOpen ? 'Close Navigation Menu' : 'Open Navigation Menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>

          {/* Mobile Controls (<768px) — Clean, Tappable, Zero-Overlap Layout */}
          <div className="flex md:hidden items-center gap-1.5 shrink-0">
            {!user ? (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-900 text-emerald-400 text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Login
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAccount}
                aria-label="Signed-In Account"
                title={`Signed-In Account (${user.email || 'User'})`}
                className="w-8 h-8 rounded-full overflow-hidden border border-emerald-500/40 bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
              >
                {toSafeMediaUrl(user.photoURL) ? (
                  <img src={toSafeMediaUrl(user.photoURL)!} alt="Account Avatar" width={32} height={32} decoding="async" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-emerald-400 font-bold text-xs">
                    {(employeeProfile?.fullName || userProfile?.displayName || user.email || 'U')[0].toUpperCase()}
                  </span>
                )}
              </button>
            )}

            {roleLayout.primaryAction === 'employee_admin_panel' && (
              <button
                type="button"
                onClick={onOpenAdminConsole}
                data-testid="mobile-employee-admin-panel-btn"
                className="px-2.5 py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer flex items-center gap-1 whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Admin</span>
              </button>
            )}

            {(roleLayout.primaryAction === 'admin_portal' ||
              roleLayout.primaryAction === 'bootstrap_admin') && (
              <button
                type="button"
                onClick={onOpenAdminConsole}
                data-testid="mobile-admin-portal-btn"
                className="px-2.5 py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer flex items-center gap-1 whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{roleLayout.mobilePrimaryLabel}</span>
              </button>
            )}

            {roleLayout.primaryAction === 'employee_portal' && (
              <button
                type="button"
                onClick={() => (onOpenEmployeePortal ? onOpenEmployeePortal() : onOpenAccount())}
                data-testid="mobile-employee-portal-btn"
                className="px-2.5 py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer flex items-center gap-1 whitespace-nowrap"
              >
                <Briefcase className="w-3.5 h-3.5 shrink-0" />
                <span>Portal</span>
              </button>
            )}

            {roleLayout.primaryAction === 'request_demo' && (
              <button
                type="button"
                onClick={onRequestDemo}
                className="px-2.5 py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs whitespace-nowrap cursor-pointer"
              >
                Demo
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="flex items-center justify-center w-10 h-10 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900 focus:outline-none cursor-pointer shrink-0"
              aria-label={mobileMenuOpen ? 'Close Navigation Menu' : 'Open Navigation Menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-800 bg-slate-950/95 px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-1.5 max-h-[82dvh] overflow-y-auto overscroll-contain">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => handleNavClick(item.id)}
              className={`w-full text-left px-3.5 py-3 text-base font-semibold rounded-xl transition-colors ${
                activeSection === item.id
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}

          <div className="pt-3 border-t border-slate-800/80 flex flex-col gap-2">
            {/* Mobile Theme Toggle inside Drawer */}
            <button
              type="button"
              onClick={onToggleTheme}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-200 text-sm font-medium cursor-pointer"
              aria-label={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" />
                  <span>Switch to Light Theme</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-indigo-500" />
                  <span>Switch to Dark Theme</span>
                </>
              )}
            </button>

            {user ? (
              <>
                {roleLayout.showMyHistory && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenUserHistory();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-200 text-sm font-medium"
                  >
                    <Clock className="w-4 h-4 text-indigo-400" />
                    <span>My Submissions &amp; History{userActivityCount > 0 ? ` (${userActivityCount})` : ''}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onOpenAccount();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-200 text-sm font-medium"
                >
                  <UserIcon className="w-4 h-4 text-emerald-400" />
                  <span>{isEmployeeStaffOnly || isEmployee ? 'Employee Account' : isAdmin ? 'Admin Account' : 'Signed-In Account'} ({employeeProfile?.fullName || userProfile?.displayName || user.email?.split('@')[0]})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenSettings();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-200 text-sm font-medium"
                >
                  <Settings className="w-4 h-4 text-slate-400" />
                  <span>Portal Settings &amp; Preferences</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 text-sm font-medium"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onOpenAuth('login');
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-emerald-400 font-bold text-sm"
              >
                <LogIn className="w-4 h-4" />
                <span>Login / Register with Gmail</span>
              </button>
            )}

            {/* Mobile Drawer Primary Role CTA (Admin Command removed) */}
            {roleLayout.primaryAction === 'employee_admin_panel' && (
              <button
                type="button"
                onClick={() => {
                  onOpenAdminConsole();
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm mt-1"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Open Admin Panel{leadCount > 0 ? ` (${leadCount})` : ''}</span>
              </button>
            )}

            {(roleLayout.primaryAction === 'admin_portal' ||
              roleLayout.primaryAction === 'bootstrap_admin') && (
              <button
                type="button"
                onClick={() => {
                  onOpenAdminConsole();
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm mt-1"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {roleLayout.primaryAction === 'admin_portal'
                    ? `Open Admin Portal${leadCount > 0 ? ` (${leadCount})` : ''}`
                    : 'Setup First Super Admin'}
                </span>
              </button>
            )}

            {roleLayout.primaryAction === 'employee_portal' && (
              <button
                type="button"
                onClick={() => {
                  if (onOpenEmployeePortal) {
                    onOpenEmployeePortal();
                  } else {
                    onOpenAccount();
                  }
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm mt-1"
              >
                <Briefcase className="w-4 h-4" />
                <span>Open Employee Portal</span>
              </button>
            )}

            {roleLayout.primaryAction === 'request_demo' && (
              <button
                type="button"
                onClick={() => {
                  onRequestDemo();
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm mt-1"
              >
                <Calendar className="w-4 h-4" />
                <span>Request For ERP Demo</span>
              </button>
            )}
          </div>
        </div>
      )}
      {/* Subtle scroll-activated emerald bottom highlight line */}
      <span aria-hidden="true" className="dhanexa-navbar-scroll-accent" />
    </header>
  );
};
