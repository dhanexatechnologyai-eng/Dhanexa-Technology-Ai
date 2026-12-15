import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Hero } from './components/Hero.tsx';
import { ShristiAiShowcase } from './components/ShristiAiShowcase.tsx';
import { ErpInteractiveDemo } from './components/ErpInteractiveDemo.tsx';
import { ServicesSection } from './components/ServicesSection.tsx';
import { AboutSection } from './components/AboutSection.tsx';
import { PortfolioSection } from './components/PortfolioSection.tsx';
import { FAQSection } from './components/FAQSection.tsx';
import { EnquirySection } from './components/EnquirySection.tsx';
import { Footer } from './components/Footer.tsx';
import { ToastNotification } from './components/ToastNotification.tsx';
import { Seo } from './components/Seo.tsx';
import type { LegalModalTab } from './components/PrivacyLegalModal.tsx';
import { PrivacyConsentBanner } from './components/PrivacyConsentBanner.tsx';

const DemoRequestModal = lazy(() =>
  import('./components/DemoRequestModal.tsx').then((m) => ({ default: m.DemoRequestModal }))
);
const AdminLeadsDrawer = lazy(() =>
  import('./components/AdminLeadsDrawer.tsx').then((m) => ({ default: m.AdminLeadsDrawer }))
);
const UserHistoryModal = lazy(() =>
  import('./components/UserHistoryModal.tsx').then((m) => ({ default: m.UserHistoryModal }))
);
const PartnerPortalModal = lazy(() =>
  import('./components/PartnerPortalModal.tsx').then((m) => ({ default: m.PartnerPortalModal }))
);
const AuthModal = lazy(() =>
  import('./components/AuthModal.tsx').then((m) => ({ default: m.AuthModal }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal.tsx').then((m) => ({ default: m.SettingsModal }))
);
const AccountModal = lazy(() =>
  import('./components/AccountModal.tsx').then((m) => ({ default: m.AccountModal }))
);
const AdminPortalPage = lazy(() =>
  import('./components/admin/AdminPortalPage.tsx').then((m) => ({ default: m.AdminPortalPage }))
);
const EmployeePortalPage = lazy(() =>
  import('./components/employee/EmployeePortalPage.tsx').then((m) => ({
    default: m.EmployeePortalPage,
  }))
);
const NotFoundPage = lazy(() =>
  import('./components/NotFoundPage.tsx').then((m) => ({ default: m.NotFoundPage }))
);
const PrivacyLegalModal = lazy(() =>
  import('./components/PrivacyLegalModal.tsx').then((m) => ({ default: m.PrivacyLegalModal }))
);
import {
  loadSiteConsentPreferences,
  saveSiteConsentPreferences,
  SiteConsentPreferences,
} from './utils/dpdpCompliance.ts';
import { recordWebsiteVisitOncePerSession } from './lib/visitorService.ts';
import {
  canManageCrm,
  canPurgeCollections,
  getDefaultAdminModule,
} from './utils/adminLogic.ts';
import { parsePortalResetUrlParams } from './utils/authResetLogic.ts';
import { resolveEffectiveSeoTags } from './utils/seoLogic.ts';
import { FAQ_ITEMS } from './data/faqData.ts';
import {
  AdminModuleId,
  CaseStudy,
  EnquirySubmission,
  PartnerSubmission,
  ServiceDetail,
  ServiceId,
  SiteSettings,
} from './types/index.ts';
import {
  SAMPLE_SEEDED_IDS,
  ToastItem,
  clearCachedSessionHistory,
  createLeadToast,
  createPartnerToast,
  filterUserLeads,
  filterUserPartners,
  mergeRecordsById,
} from './utils/userHistory.ts';
import { SERVICES_DATA } from './data/servicesData.ts';
import { CASE_STUDIES } from './data/portfolioData.ts';
import { computeAdminCommandMetrics } from './utils/adminCommand.ts';
import {
  AdminActor,
  DEFAULT_SITE_SETTINGS,
  createLeadInFirestore,
  createPartnerInFirestore,
  logLeadEmailSent,
  purgeAllDemoSubmissionsFromFirestore,
  purgeAllLeadsFromFirestore,
  purgeAllPartnersFromFirestore,
  subscribeAdminLeads,
  subscribeAdminPartners,
  subscribePublishedPortfolio,
  subscribePublishedServices,
  subscribeSiteSettings,
  subscribeUserLeads,
  subscribeUserPartners,
  updateLeadRecord,
  updatePartnerRecord,
} from './lib/adminService.ts';

const THEME_STORAGE_KEY = 'dhanexa_theme_v1';

type AppRoutePath = '/' | '/admin' | '/employee' | '/404';

function getCurrentRoutePath(): AppRoutePath {
  if (typeof window === 'undefined') return '/';
  const pathname = window.location.pathname;
  if (pathname === '/' || pathname === '/index.html' || pathname === '') return '/';
  if (pathname.startsWith('/admin')) return '/admin';
  if (pathname.startsWith('/employee')) return '/employee';
  return '/404';
}

const DhanexaPortalApp: React.FC = () => {
  const { user, userProfile, isAdmin, adminRole, isEmployee, updateUserSettings } = useAuth();

  const [routePath, setRoutePath] = useState<AppRoutePath>(() => getCurrentRoutePath());
  const isAdminRoute = routePath === '/admin';
  const isEmployeeRoute = routePath === '/employee';
  const isNotFoundRoute = routePath === '/404';
  const [adminInitialModule, setAdminInitialModule] = useState<AdminModuleId>('dashboard');
  const [activeSection, setActiveSection] = useState<string>('hero');
  const [selectedServiceId, setSelectedServiceId] = useState<ServiceId>('college-erp');

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  // Firestore-managed dynamic public content (falls back cleanly to static seed data)
  const [publicServices, setPublicServices] = useState<ServiceDetail[]>(SERVICES_DATA);
  const [publicPortfolio, setPublicPortfolio] = useState<CaseStudy[]>(CASE_STUDIES);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);

  // Authoritative session-scoped leads & partners (never leaked across logout via localStorage)
  const [leads, setLeads] = useState<EnquirySubmission[]>([]);
  const [partners, setPartners] = useState<PartnerSubmission[]>([]);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Modal & Drawer State
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [selectedCaseStudy, setSelectedCaseStudy] = useState<CaseStudy | null>(null);
  const [demoDefaultServiceId, setDemoDefaultServiceId] = useState<ServiceId>('college-erp');
  const [adminDrawerOpen, setAdminDrawerOpen] = useState(false);
  const [adminDrawerTab, setAdminDrawerTab] = useState<'leads' | 'users' | 'partners' | 'erp'>('leads');
  const [userHistoryOpen, setUserHistoryOpen] = useState(false);
  const [partnerModalOpen, setPartnerModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authDefaultMode, setAuthDefaultMode] = useState<'login' | 'register'>('login');
  const [authInitialEmail, setAuthInitialEmail] = useState('');
  const [authResetCode, setAuthResetCode] = useState<string | null>(null);
  const [authResetVerified, setAuthResetVerified] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<LegalModalTab | null>(null);
  const [siteConsent, setSiteConsent] = useState<SiteConsentPreferences>(() =>
    loadSiteConsentPreferences()
  );
  const [consentBannerForcedOpen, setConsentBannerForcedOpen] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const handleSaveSiteConsent = (
    prefs: Pick<SiteConsentPreferences, 'analytics' | 'communications'>
  ) => {
    const saved = saveSiteConsentPreferences(prefs);
    setSiteConsent(saved);
    setConsentBannerForcedOpen(false);
    if (user && userProfile) {
      updateUserSettings({ productUpdates: prefs.communications }).catch(() => {});
    }
  };

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  // Record anonymous, non-PII aggregate website visit once per browser session on public routes
  useEffect(() => {
    if (!isAdminRoute && !isEmployeeRoute && !isNotFoundRoute) {
      recordWebsiteVisitOncePerSession().catch(() => {});
    }
  }, [isAdminRoute, isEmployeeRoute, isNotFoundRoute]);

  // Auto-open AuthModal when returning from a Firebase password reset link on the main portal
  useEffect(() => {
    if (typeof window === 'undefined' || isEmployeeRoute) return;
    const parsed = parsePortalResetUrlParams(window.location.search);
    if (parsed.oobCode || parsed.resetVerified) {
      setAuthDefaultMode('login');
      setAuthInitialEmail(parsed.email);
      setAuthResetCode(parsed.oobCode);
      setAuthResetVerified(parsed.resetVerified);
      setAuthModalOpen(true);
    }
  }, [isEmployeeRoute]);

  const clearAuthResetParams = () => {
    setAuthResetCode(null);
    setAuthResetVerified(false);
    if (typeof window !== 'undefined' && window.location.search) {
      const parsed = parsePortalResetUrlParams(window.location.search);
      if (parsed.oobCode || parsed.resetVerified) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  };

  // Sync browser back/forward navigation between /, /admin, and /employee
  useEffect(() => {
    const onPopState = () => setRoutePath(getCurrentRoutePath());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Admins and employees manage submissions in /admin rather than the customer My History modal
  useEffect(() => {
    if ((isAdmin || isEmployee) && userHistoryOpen) {
      setUserHistoryOpen(false);
    }
  }, [isAdmin, isEmployee, userHistoryOpen]);

  const navigateToPath = (path: AppRoutePath) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoutePath(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Subscribe to public Firestore CMS collections
  useEffect(() => {
    const unsubServices = subscribePublishedServices((list) => setPublicServices(list));
    const unsubPortfolio = subscribePublishedPortfolio((list) => setPublicPortfolio(list));
    const unsubSettings = subscribeSiteSettings((cfg) => setSiteSettings(cfg));
    return () => {
      unsubServices();
      unsubPortfolio();
      unsubSettings();
    };
  }, []);

  // Real-time Firestore sync: Admins receive ALL active Firestore leads/partners; regular users receive their own.
  // When signed out, immediately purge all in-memory & cached session records and close account/history drawers.
  useEffect(() => {
    if (!user?.uid) {
      clearCachedSessionHistory();
      setLeads([]);
      setPartners([]);
      setUserHistoryOpen(false);
      setAdminDrawerOpen(false);
      setAccountOpen(false);
      return;
    }

    if (isEmployeeRoute || adminRole === 'hr_admin') {
      setLeads([]);
      setPartners([]);
      return;
    }

    if (isAdmin && canManageCrm(adminRole)) {
      const unsubLeads = subscribeAdminLeads((remoteLeads) => {
        const activeRemote = remoteLeads
          .filter((r) => !r.deletedAt)
          .map((r) => ({ ...r, syncStatus: 'synced' as const }));
        setLeads(activeRemote);
      }, 150);
      const unsubPartners = subscribeAdminPartners((remotePartners) => {
        const activeRemote = remotePartners
          .filter((r) => !r.deletedAt)
          .map((r) => ({ ...r, syncStatus: 'synced' as const }));
        setPartners(activeRemote);
      }, 150);
      return () => {
        unsubLeads();
        unsubPartners();
      };
    }

    const unsubLeads = subscribeUserLeads(user.uid, (remoteLeads, deletedIds) => {
      const deletedSet = new Set(deletedIds);
      const syncedRemote = remoteLeads.map((r) => ({ ...r, syncStatus: 'synced' as const }));
      setLeads((prev) =>
        mergeRecordsById(
          syncedRemote,
          prev.filter((item) => !deletedSet.has(item.id))
        )
      );
    });
    const unsubPartners = subscribeUserPartners(user.uid, (remotePartners, deletedIds) => {
      const deletedSet = new Set(deletedIds);
      const syncedRemote = remotePartners.map((r) => ({ ...r, syncStatus: 'synced' as const }));
      setPartners((prev) =>
        mergeRecordsById(
          syncedRemote,
          prev.filter((item) => !deletedSet.has(item.id))
        )
      );
    });
    return () => {
      unsubLeads();
      unsubPartners();
    };
  }, [user?.uid, isAdmin, adminRole, isEmployeeRoute]);

  // Retry any unsynced local leads/partners on mount, sign-in, or network reconnect
  const retriedSessionIdsRef = React.useRef<Set<string>>(new Set());
  useEffect(() => {
    const syncPendingSubmissions = async () => {
      const pendingLeads = leads.filter(
        (l) =>
          !SAMPLE_SEEDED_IDS.has(l.id) &&
          !l.deletedAt &&
          l.syncStatus !== 'synced' &&
          !retriedSessionIdsRef.current.has(l.id)
      );
      for (const lead of pendingLeads) {
        retriedSessionIdsRef.current.add(lead.id);
        const res = await createLeadInFirestore(lead, user);
        setLeads((prev) =>
          prev.map((item) =>
            item.id === lead.id
              ? {
                  ...item,
                  userId: user?.uid || item.userId,
                  userEmail: user?.email || item.userEmail,
                  syncStatus: res.synced ? 'synced' : 'failed',
                  syncError: res.error,
                }
              : item
          )
        );
      }

      const pendingPartners = partners.filter(
        (p) =>
          !SAMPLE_SEEDED_IDS.has(p.id) &&
          !p.deletedAt &&
          p.syncStatus !== 'synced' &&
          !retriedSessionIdsRef.current.has(p.id)
      );
      for (const partner of pendingPartners) {
        retriedSessionIdsRef.current.add(partner.id);
        const res = await createPartnerInFirestore(partner, user);
        setPartners((prev) =>
          prev.map((item) =>
            item.id === partner.id
              ? {
                  ...item,
                  userId: user?.uid || item.userId,
                  userEmail: user?.email || item.userEmail,
                  syncStatus: res.synced ? 'synced' : 'failed',
                  syncError: res.error,
                }
              : item
          )
        );
      }
    };

    syncPendingSubmissions();

    const handleOnline = () => {
      retriedSessionIdsRef.current.clear();
      syncPendingSubmissions();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [user?.uid]);

  // Compute live SEO, OpenGraph, Twitter Card, canonical URL, robots & JSON-LD metadata
  const resolvedSeoTags = useMemo(
    () =>
      resolveEffectiveSeoTags(siteSettings, {
        path: isAdminRoute ? '/admin' : isEmployeeRoute ? '/employee' : '/',
        isAdminRoute,
        isEmployeeRoute,
        isNotFoundRoute,
        faqItems: FAQ_ITEMS,
      }),
    [siteSettings, isAdminRoute, isEmployeeRoute, isNotFoundRoute]
  );

  // Apply light/dark root class
  useEffect(() => {
    const html = document.documentElement;
    if (theme === 'light') {
      html.classList.add('light');
      html.classList.remove('dark');
    } else {
      html.classList.add('dark');
      html.classList.remove('light');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Remove any legacy cached leads/partners from browser localStorage on initial mount
  useEffect(() => {
    clearCachedSessionHistory();
  }, []);

  const handleToggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user && userProfile) {
      updateUserSettings({ theme: next }).catch(() => {});
    }
  };

  const navigateToSection = (sectionId: string) => {
    setActiveSection(sectionId);
    if (sectionId === 'hero') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const addToast = (toast: ToastItem) => {
    setToasts((prev) => [toast, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== toast.id));
    }, 6000);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const handleOpenDemoModal = (study: CaseStudy | null = null, serviceId?: ServiceId) => {
    setSelectedCaseStudy(study);
    setDemoDefaultServiceId(serviceId || 'college-erp');
    setDemoModalOpen(true);
  };

  const handleLeadSubmitted = async (
    submission: EnquirySubmission
  ): Promise<{ synced: boolean; error?: string }> => {
    const enriched: EnquirySubmission = {
      ...submission,
      status: 'new',
      priority: submission.priority || 'medium',
      userId: user?.uid || '',
      userEmail: user?.email || submission.email,
      syncStatus: 'pending',
    };
    if (user?.uid) {
      setLeads((prev) => mergeRecordsById([enriched], prev));
    }

    const result = await createLeadInFirestore(enriched, user);
    if (user?.uid) {
      setLeads((prev) =>
        prev.map((item) =>
          item.id === enriched.id
            ? {
                ...item,
                syncStatus: result.synced ? 'synced' : 'failed',
                syncError: result.error,
              }
            : item
        )
      );
    }

    if (result.synced) {
      addToast(createLeadToast(enriched));
    } else {
      addToast({
        id: `toast-sync-err-${Date.now()}`,
        title: 'Cloud Sync Pending',
        description: `Reference ${enriched.id} could not sync right now (${result.code || 'offline'}). Please try again when connected.`,
        referenceId: enriched.id,
        variant: 'info',
      });
    }
    return { synced: result.synced, error: result.error };
  };

  const handlePartnerSubmitted = async (
    submission: PartnerSubmission
  ): Promise<{ synced: boolean; error?: string }> => {
    const enriched: PartnerSubmission = {
      ...submission,
      status: 'new',
      userId: user?.uid || '',
      userEmail: user?.email || submission.email,
      syncStatus: 'pending',
    };
    if (user?.uid) {
      setPartners((prev) => mergeRecordsById([enriched], prev));
    }

    const result = await createPartnerInFirestore(enriched, user);
    if (user?.uid) {
      setPartners((prev) =>
        prev.map((item) =>
          item.id === enriched.id
            ? {
                ...item,
                syncStatus: result.synced ? 'synced' : 'failed',
                syncError: result.error,
              }
            : item
        )
      );
    }

    if (result.synced) {
      addToast(createPartnerToast(enriched));
    } else {
      addToast({
        id: `toast-sync-err-${Date.now()}`,
        title: 'Cloud Sync Pending',
        description: `Reference ${enriched.id} could not sync right now (${result.code || 'offline'}). Please try again when connected.`,
        referenceId: enriched.id,
        variant: 'info',
      });
    }
    return { synced: result.synced, error: result.error };
  };

  const currentAdminActor: AdminActor | null =
    isAdmin && user && adminRole
      ? {
          uid: user.uid,
          email: user.email || 'admin@dhanexatechnologies.site',
          role: adminRole,
        }
      : null;

  const handleUpdateLeadStatus = (
    id: string,
    status: EnquirySubmission['status'],
    fallbackLead?: EnquirySubmission
  ) => {
    const existingLead = leads.find((l) => l.id === id) || fallbackLead;
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status } : l)));
    if (
      currentAdminActor &&
      existingLead &&
      !SAMPLE_SEEDED_IDS.has(id) &&
      canManageCrm(currentAdminActor.role)
    ) {
      updateLeadRecord(currentAdminActor, existingLead, { status }, 'UPDATE_LEAD_STATUS').catch(
        (err) => console.warn('Failed to sync lead status to Firestore:', err)
      );
    }
  };

  const handleUpdateLeadPriority = async (
    id: string,
    priority: NonNullable<EnquirySubmission['priority']>,
    fallbackLead?: EnquirySubmission
  ) => {
    const existingLead = leads.find((l) => l.id === id) || fallbackLead;
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, priority } : l)));
    if (
      currentAdminActor &&
      existingLead &&
      !SAMPLE_SEEDED_IDS.has(id) &&
      canManageCrm(currentAdminActor.role)
    ) {
      await updateLeadRecord(
        currentAdminActor,
        existingLead,
        { priority },
        'UPDATE_LEAD_PRIORITY'
      );
    }
  };

  const handleUpdatePartnerStatus = (id: string, status: PartnerSubmission['status']) => {
    const existingPartner = partners.find((p) => p.id === id);
    setPartners((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
    if (
      currentAdminActor &&
      existingPartner &&
      !SAMPLE_SEEDED_IDS.has(id) &&
      canManageCrm(currentAdminActor.role)
    ) {
      updatePartnerRecord(
        currentAdminActor,
        existingPartner,
        { status },
        'UPDATE_PARTNER_STATUS'
      ).catch((err) => console.warn('Failed to sync partner status to Firestore:', err));
    }
  };

  const handleSendLeadEmail = (
    lead: EnquirySubmission,
    templateLabel: string,
    subject: string
  ) => {
    if (currentAdminActor) {
      logLeadEmailSent(currentAdminActor, lead, templateLabel, subject).catch((err) =>
        console.warn('Failed to record lead email activity log:', err)
      );
    }
    addToast({
      id: `toast-email-${Date.now()}`,
      title: 'Lead Email Prepared',
      description: `Template "${templateLabel}" launched for ${lead.name} (${lead.email}).`,
      referenceId: lead.id,
      variant: 'success',
    });
  };

  const handleClearUserHistory = () => {
    const currentIdentity = user ? { uid: user.uid, email: user.email } : null;
    const myLeadIds = new Set(filterUserLeads(leads, currentIdentity).map((l) => l.id));
    const myPartnerIds = new Set(filterUserPartners(partners, currentIdentity).map((p) => p.id));
    setLeads((prev) => prev.filter((l) => !myLeadIds.has(l.id)));
    setPartners((prev) => prev.filter((p) => !myPartnerIds.has(p.id)));
  };

  const canPurgeFirestore = Boolean(
    currentAdminActor && canPurgeCollections(currentAdminActor.role)
  );

  const handlePurgeDrawerLeads = async () => {
    if (canPurgeFirestore && currentAdminActor) {
      const deleted = await purgeAllLeadsFromFirestore(currentAdminActor);
      setLeads([]);
      addToast({
        id: `toast-purge-leads-${Date.now()}`,
        title: 'Firebase Leads Cleared',
        description: `Permanently removed ${deleted} lead(s) from Firestore.`,
        referenceId: 'FIREBASE-PURGE',
        variant: 'success',
      });
    } else {
      setLeads([]);
    }
  };

  const handlePurgeDrawerPartners = async () => {
    if (canPurgeFirestore && currentAdminActor) {
      const deleted = await purgeAllPartnersFromFirestore(currentAdminActor);
      setPartners([]);
      addToast({
        id: `toast-purge-partners-${Date.now()}`,
        title: 'Firebase Partners Cleared',
        description: `Permanently removed ${deleted} partner application(s) from Firestore.`,
        referenceId: 'FIREBASE-PURGE',
        variant: 'success',
      });
    } else {
      setPartners([]);
    }
  };

  const handlePurgeDrawerAll = async () => {
    if (canPurgeFirestore && currentAdminActor) {
      const res = await purgeAllDemoSubmissionsFromFirestore(currentAdminActor);
      setLeads([]);
      setPartners([]);
      addToast({
        id: `toast-purge-all-${Date.now()}`,
        title: 'Firebase Fresh Start Complete',
        description: `Permanently deleted ${res.leadsDeleted} lead(s) and ${res.partnersDeleted} partner(s) from Firestore.`,
        referenceId: 'FIREBASE-PURGE',
        variant: 'success',
      });
    } else {
      setLeads([]);
      setPartners([]);
    }
  };

  const userActivityCount = useMemo(() => {
    if (!user?.uid || isAdmin || isEmployee) return 0;
    const identity = { uid: user.uid, email: user.email };
    return (
      filterUserLeads(leads, identity).length +
      filterUserPartners(partners, identity).length
    );
  }, [leads, partners, user, isAdmin, isEmployee]);

  const adminMetrics = useMemo(
    () => computeAdminCommandMetrics(leads, partners),
    [leads, partners]
  );

  if (isNotFoundRoute) {
    const unknownPath =
      typeof window !== 'undefined' ? window.location.pathname : '/404';
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
        <NotFoundPage pathname={unknownPath} onGoHome={() => navigateToPath('/')} />
      </Suspense>
    );
  }

  if (isEmployeeRoute) {
    return (
      <>
        <Seo
          title={resolvedSeoTags.documentTitle}
          description={resolvedSeoTags.description}
          path="/employee"
          image={resolvedSeoTags.ogImage}
          siteName={resolvedSeoTags.ogSiteName}
          noindex
        />
        <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
          <EmployeePortalPage
            siteSettings={siteSettings}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onExitPortal={() => navigateToPath('/')}
            onOpenAdminPanel={
              isAdmin
                ? () => {
                    setAdminInitialModule(getDefaultAdminModule(adminRole));
                    navigateToPath('/admin');
                  }
                : undefined
            }
          />
        </Suspense>
      </>
    );
  }

  if (isAdminRoute) {
    return (
      <>
        <Seo
          title={resolvedSeoTags.documentTitle}
          description={resolvedSeoTags.description}
          path="/admin"
          image={resolvedSeoTags.ogImage}
          siteName={resolvedSeoTags.ogSiteName}
          noindex
        />
        <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
          <AdminPortalPage
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onExitAdmin={() => navigateToPath('/')}
            onOpenEmployeePortal={() => navigateToPath('/employee')}
            initialModule={adminInitialModule}
          />
        </Suspense>
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <Seo
        title={resolvedSeoTags.documentTitle}
        description={resolvedSeoTags.description}
        path="/"
        image={resolvedSeoTags.ogImage}
        keywords={resolvedSeoTags.keywords}
        type={resolvedSeoTags.ogType as 'website' | 'article' | 'organization'}
        siteName={resolvedSeoTags.ogSiteName}
        jsonLd={resolvedSeoTags.jsonLd}
      />
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <Navbar
        siteSettings={siteSettings}
        activeSection={activeSection}
        onNavigate={navigateToSection}
        onRequestDemo={() => handleOpenDemoModal(null)}
        onOpenAdminConsole={() => {
          setAdminInitialModule(getDefaultAdminModule(adminRole));
          navigateToPath('/admin');
        }}
        onOpenEmployeePortal={() => navigateToPath('/employee')}
        onOpenUserHistory={() => {
          if (user && !isAdmin && !isEmployee) setUserHistoryOpen(true);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAccount={() => setAccountOpen(true)}
        onOpenAuth={(mode = 'login') => {
          setAuthDefaultMode(mode);
          setAuthModalOpen(true);
        }}
        leadCount={adminMetrics.totalActiveLeads + adminMetrics.totalActivePartners}
        userActivityCount={userActivityCount}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      <main className="flex-1">
        <Hero
          onExploreErp={() => navigateToSection('erp-demo')}
          onExploreShristiAi={() => navigateToSection('shristi-ai')}
          onRequestDemo={() => handleOpenDemoModal(null, 'college-erp')}
          onOpenEnquiry={() => navigateToSection('enquiry')}
        />

        <ShristiAiShowcase
          onRequestDemo={() => handleOpenDemoModal(null, 'ai-chatbots')}
          onExploreErp={() => navigateToSection('erp-demo')}
        />

        <ErpInteractiveDemo onRequestDemo={() => handleOpenDemoModal(null, 'college-erp')} />

        <ServicesSection
          services={publicServices}
          onSelectServiceForEnquiry={(serviceId) => {
            setSelectedServiceId(serviceId);
            navigateToSection('enquiry');
          }}
          onRequestDemo={(serviceId) => handleOpenDemoModal(null, serviceId || 'college-erp')}
        />

        <AboutSection
          onRequestDemo={() => handleOpenDemoModal(null)}
          onOpenEnquiry={() => navigateToSection('enquiry')}
          onOpenPartnerModal={() => setPartnerModalOpen(true)}
        />

        <PortfolioSection
          studies={publicPortfolio}
          onRequestCaseConsultation={(study) => handleOpenDemoModal(study)}
        />

        <FAQSection
          onRequestDemo={() => handleOpenDemoModal(null)}
          onOpenEnquiry={() => navigateToSection('enquiry')}
        />

        <EnquirySection
          services={publicServices}
          siteSettings={siteSettings}
          selectedServiceId={selectedServiceId}
          onServiceChange={setSelectedServiceId}
          onEnquirySubmitted={handleLeadSubmitted}
          onRequestDemo={() => handleOpenDemoModal(null)}
          onOpenPrivacyNotice={() => setLegalModalTab('privacy')}
        />
      </main>

      <Footer
        services={publicServices}
        siteSettings={siteSettings}
        onNavigate={navigateToSection}
        onSelectService={(serviceId) => {
          setSelectedServiceId(serviceId);
          navigateToSection('enquiry');
        }}
        onRequestDemo={() => handleOpenDemoModal(null)}
        onOpenAdminLeads={() => navigateToPath('/admin')}
        onOpenEmployeePortal={() => navigateToPath('/employee')}
        onOpenPrivacyLegal={(tab) => setLegalModalTab(tab)}
        onOpenConsentBanner={() => setConsentBannerForcedOpen(true)}
      />

      {demoModalOpen && (
        <Suspense fallback={null}>
          <DemoRequestModal
            isOpen={demoModalOpen}
            onClose={() => {
              setDemoModalOpen(false);
              setSelectedCaseStudy(null);
            }}
            onDemoSubmitted={handleLeadSubmitted}
            caseStudy={selectedCaseStudy}
            services={publicServices}
            siteSettings={siteSettings}
            defaultServiceId={demoDefaultServiceId}
            onOpenPrivacyNotice={() => setLegalModalTab('privacy')}
          />
        </Suspense>
      )}

      {adminDrawerOpen && (
        <Suspense fallback={null}>
          <AdminLeadsDrawer
            isOpen={adminDrawerOpen}
            onClose={() => setAdminDrawerOpen(false)}
            leads={leads}
            partners={partners}
            initialTab={adminDrawerTab}
            onUpdateStatus={handleUpdateLeadStatus}
            onUpdatePriority={handleUpdateLeadPriority}
            onUpdatePartnerStatus={handleUpdatePartnerStatus}
            onSendLeadEmail={handleSendLeadEmail}
            onClearLeads={handlePurgeDrawerLeads}
            onClearPartners={handlePurgeDrawerPartners}
            onClearAll={handlePurgeDrawerAll}
          />
        </Suspense>
      )}

      {user && !isAdmin && !isEmployee && userHistoryOpen && (
        <Suspense fallback={null}>
          <UserHistoryModal
            isOpen={userHistoryOpen}
            onClose={() => setUserHistoryOpen(false)}
            leads={leads}
            partners={partners}
            onRequestNewDemo={() => handleOpenDemoModal(null, 'college-erp')}
            onClearHistory={handleClearUserHistory}
          />
        </Suspense>
      )}

      {partnerModalOpen && (
        <Suspense fallback={null}>
          <PartnerPortalModal
            isOpen={partnerModalOpen}
            onClose={() => setPartnerModalOpen(false)}
            onPartnerSubmitted={handlePartnerSubmitted}
            onOpenPrivacyNotice={() => setLegalModalTab('privacy')}
          />
        </Suspense>
      )}

      {authModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
            defaultMode={authDefaultMode}
            initialEmail={authInitialEmail}
            initialResetCode={authResetCode}
            initialResetVerified={authResetVerified}
            onClearResetParams={clearAuthResetParams}
          />
        </Suspense>
      )}

      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            isOpen={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            theme={theme}
            onToggleTheme={handleToggleTheme}
          />
        </Suspense>
      )}

      {accountOpen && (
        <Suspense fallback={null}>
          <AccountModal
            isOpen={accountOpen}
            onClose={() => setAccountOpen(false)}
            userActivityCount={userActivityCount}
            onOpenUserHistory={() => {
              if (user && !isAdmin && !isEmployee) setUserHistoryOpen(true);
            }}
            onOpenAdminConsole={() => navigateToPath('/admin')}
            onOpenEmployeePortal={() => navigateToPath('/employee')}
            leads={leads}
            partners={partners}
            onOpenPrivacyLegal={(tab) => setLegalModalTab(tab)}
            siteConsent={siteConsent}
            onUpdateSiteConsent={handleSaveSiteConsent}
          />
        </Suspense>
      )}

      {legalModalTab !== null && (
        <Suspense fallback={null}>
          <PrivacyLegalModal
            isOpen={legalModalTab !== null}
            initialTab={legalModalTab || 'privacy'}
            onClose={() => setLegalModalTab(null)}
          />
        </Suspense>
      )}

      <PrivacyConsentBanner
        isOpen={consentBannerForcedOpen}
        preferences={siteConsent}
        onSave={handleSaveSiteConsent}
        onDismiss={() => setConsentBannerForcedOpen(false)}
        onOpenPrivacyNotice={() => {
          setConsentBannerForcedOpen(false);
          setLegalModalTab('privacy');
        }}
      />

      <ToastNotification
        toasts={toasts}
        onDismiss={dismissToast}
        actionLabel={
          isAdmin ? 'Open Admin Portal' : user ? 'View My History' : 'Sign In to Track'
        }
        onViewHistory={() => {
          if (isAdmin) {
            navigateToPath('/admin');
          } else if (user) {
            setUserHistoryOpen(true);
          } else {
            setAuthDefaultMode('login');
            setAuthModalOpen(true);
          }
        }}
      />
    </div>
  );
};

export function App() {
  return (
    <AuthProvider>
      <DhanexaPortalApp />
    </AuthProvider>
  );
}

export default App;
