import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  onSnapshot,
  writeBatch,
  QueryDocumentSnapshot,
  DocumentData,
  QueryConstraint,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  db,
  auth,
  OperationType,
  handleFirestoreError,
} from './firebase.ts';
import {
  sanitizeAdminLeadForFirestore,
  sanitizeLeadForFirestore,
  sanitizePartnerForFirestore,
  stripUndefinedFields,
} from '../utils/firestoreSanitizer.ts';
import {
  sanitizeAnnouncementBanner,
  sanitizeBookingsPausedMessage,
} from '../utils/adminCommand.ts';
import { omitRedundantUid } from '../utils/accountProfileLogic.ts';
import {
  ActivityLogEntry,
  AdminMember,
  AdminRole,
  BackupSnapshot,
  CaseStudy,
  EmailTemplatesConfig,
  EnquirySubmission,
  LeadStatus,
  PartnerSubmission,
  ServiceDetail,
  SiteSeoConfig,
  SiteSettings,
  UserProfile,
} from '../types/index.ts';
import {
  DEFAULT_EMAIL_TEMPLATES,
  sanitizeEmailTemplatesConfig,
} from '../utils/emailTemplates.ts';
import { SERVICES_DATA } from '../data/servicesData.ts';
import { CASE_STUDIES } from '../data/portfolioData.ts';
import { chunkArray } from '../utils/adminLogic.ts';
import { normalizeLeadPriority } from '../utils/adminDrawerUtils.ts';
import { sanitizeSiteSeoConfig } from '../utils/seoLogic.ts';
import { assertValidUploadFile } from '../utils/securityUtils.ts';

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  id: 'site',
  siteName: 'Dhanexa Technologies',
  tagline: 'Home of ShristiAI · Odisha’s Multilingual AI',
  logoUrl: '/assets/aistudio/WhatsApp_Image_2026-11-03_at_13.42.32_0f576b48.jpeg',
  primaryPhone: '+91 82801 16812',
  secondaryPhone: '',
  whatsappNumber: '918280116812',
  email: 'info@dhanexatechnologies.site',
  address: '3rd Floor, O-Hub, Chandaka Industrial Estate, SEZ, Patia, Bhubaneswar, Odisha – 751024',
  officeHours: 'Monday – Saturday: 9:30 AM to 6:30 PM IST',
  footerText:
    'We empower institutions and enterprises with automated biometric campus ERPs, native Odia language AI agents, and full-stack software systems that drive measurable digital impact.',
  socialLinks: {
    linkedin: 'https://linkedin.com',
    instagram: 'https://instagram.com',
    facebook: 'https://facebook.com',
    youtube: 'https://youtube.com',
    x: 'https://x.com',
  },
  seo: {
    title: 'Dhanexa Technologies – Software & AI Company in Bhubaneswar',
    description:
      'Dhanexa Technologies, Bhubaneswar: College ERP with biometric & RFID attendance, ShristiAI Odia AI, custom software, web and app development.',
    keywords:
      'Dhanexa Technologies, ShristiAI, College ERP Bhubaneswar, Biometric RFID Attendance Odisha, Custom Software Bhubaneswar, Web and App Development Odisha',
    ogTitle: 'Dhanexa Technologies – Software & AI Company in Bhubaneswar',
    ogDescription:
      'Dhanexa Technologies, Bhubaneswar: College ERP with biometric & RFID attendance, ShristiAI Odia AI, custom software, web and app development.',
    ogImage:
      'https://dhanexatechnologies.site/assets/aistudio/WhatsApp_Image_2026-11-03_at_13.42.32_0f576b48.jpeg',
    ogSiteName: 'Dhanexa Technologies',
    ogType: 'website',
    ogUrl: 'https://dhanexatechnologies.site/',
    twitterCard: 'summary_large_image',
    twitterTitle: '',
    twitterDescription: '',
    twitterImage: '',
    canonicalUrl: 'https://dhanexatechnologies.site/',
  },
  announcementBanner: {
    enabled: false,
    message: '',
    variant: 'promo',
    ctaLabel: 'Explore ERP',
    ctaSection: 'erp-demo',
  },
  bookingsPaused: false,
  bookingsPausedMessage: '',
  updatedAt: new Date().toISOString(),
};

export interface AdminActor {
  uid: string;
  email: string;
  role: AdminRole;
}

export interface PaginatedResult<T> {
  items: T[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

export async function fetchPaginatedDocs<T>(
  collectionName: string,
  constraints: QueryConstraint[],
  pageSize = 20,
  cursor?: QueryDocumentSnapshot<DocumentData> | null
): Promise<PaginatedResult<T>> {
  try {
    const baseConstraints = [...constraints];
    if (cursor) {
      baseConstraints.push(startAfter(cursor));
    }
    baseConstraints.push(limit(pageSize + 1));

    const q = query(collection(db, collectionName), ...baseConstraints);
    const snap = await getDocs(q);
    const docs = snap.docs;
    const hasMore = docs.length > pageSize;
    const sliced = hasMore ? docs.slice(0, pageSize) : docs;

    const usesUidKey =
      collectionName === 'users' || collectionName === 'admins' || collectionName === 'employees';
    return {
      items: sliced.map(
        (d) =>
          ({
            ...(d.data() as object),
            ...(usesUidKey ? { uid: d.id } : { id: d.id }),
          }) as T
      ),
      lastDoc: sliced.length > 0 ? sliced[sliced.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionName);
    throw error;
  }
}

export async function logAdminActivity(
  actor: AdminActor,
  entry: Omit<ActivityLogEntry, 'id' | 'actorUid' | 'actorEmail' | 'actorRole' | 'createdAt'>
): Promise<void> {
  try {
    const id = `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const payload: Omit<ActivityLogEntry, 'id'> = {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: entry.action,
      targetCollection: entry.targetCollection,
      targetId: entry.targetId || '',
      targetLabel: entry.targetLabel || '',
      details: (entry.details || '').slice(0, 1000),
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'activity_logs', id), payload);
  } catch (error) {
    console.warn('Could not write activity log entry:', error);
  }
}

export async function bootstrapFirstSuperAdmin(user: User): Promise<AdminMember> {
  const now = new Date().toISOString();
  const adminDoc: AdminMember = {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || user.email?.split('@')[0] || 'Super Admin',
    role: 'super_admin',
    active: true,
    createdAt: now,
    updatedAt: now,
    createdBy: user.uid,
  };

  const batch = writeBatch(db);
  batch.set(
    doc(db, 'admins', user.uid),
    omitRedundantUid(adminDoc as unknown as Record<string, unknown>)
  );
  batch.set(doc(db, 'settings', 'bootstrap'), {
    id: 'bootstrap',
    superAdminUid: user.uid,
    initializedAt: now,
    updatedAt: now,
  });

  const logId = `LOG-BOOT-${Date.now()}`;
  batch.set(doc(db, 'activity_logs', logId), {
    actorUid: user.uid,
    actorEmail: user.email || '',
    actorRole: 'super_admin',
    action: 'BOOTSTRAP_SUPER_ADMIN',
    targetCollection: 'admins',
    targetId: user.uid,
    targetLabel: user.email || user.uid,
    details: 'Initialized first Super Admin and locked bootstrap sentinel.',
    createdAt: now,
  });

  try {
    await batch.commit();
    return adminDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'admins/bootstrap');
    throw error;
  }
}

export async function seedInitialCatalog(actor: AdminActor): Promise<{
  servicesSeeded: number;
  portfolioSeeded: number;
}> {
  const now = new Date().toISOString();
  const batch = writeBatch(db);

  SERVICES_DATA.forEach((svc, idx) => {
    const docData: ServiceDetail = {
      ...svc,
      order: idx + 1,
      published: true,
      createdAt: svc.createdAt || now,
      updatedAt: now,
      deletedAt: null,
    };
    batch.set(doc(db, 'services', svc.id), docData, { merge: true });
  });

  CASE_STUDIES.forEach((study, idx) => {
    const docData: CaseStudy = {
      ...study,
      order: idx + 1,
      published: true,
      createdAt: study.createdAt || now,
      updatedAt: now,
      deletedAt: null,
    };
    batch.set(doc(db, 'portfolio', study.id), docData, { merge: true });
  });

  batch.set(
    doc(db, 'settings', 'site'),
    { ...DEFAULT_SITE_SETTINGS, updatedAt: now, updatedBy: actor.email },
    { merge: true }
  );

  try {
    await batch.commit();
    await logAdminActivity(actor, {
      action: 'SEED_CATALOG',
      targetCollection: 'services,portfolio,settings',
      targetLabel: '8 Services & 4 Case Studies',
      details: 'Seeded default Dhanexa services, case studies, and baseline site configuration.',
    });
    return {
      servicesSeeded: SERVICES_DATA.length,
      portfolioSeeded: CASE_STUDIES.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'services/seed');
    throw error;
  }
}

/* ---------- Public Submissions (Leads & Partners) ---------- */

export interface SubmissionSyncResult {
  synced: boolean;
  error?: string;
  code?: string;
}

function logSubmissionDiagnostic(
  collectionName: 'leads' | 'partners',
  docId: string,
  payload: Record<string, unknown>,
  error: unknown
): SubmissionSyncResult {
  const errObj = error as { code?: string; message?: string } | null;
  const code = typeof errObj?.code === 'string' ? errObj.code : 'unknown';
  const message =
    error instanceof Error
      ? error.message
      : typeof errObj?.message === 'string'
      ? errObj.message
      : String(error);

  const diagnostic = {
    error: message,
    code,
    operationType: OperationType.CREATE,
    path: `${collectionName}/${docId}`,
    authInfo: {
      sdkAuthUid: auth.currentUser?.uid || null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
    },
    payloadSummary: {
      id: payload.id,
      userId: payload.userId,
      status: payload.status,
      type: payload.type ?? payload.category,
      serviceId: payload.serviceId ?? null,
      keys: Object.keys(payload),
    },
  };

  if (import.meta.env.DEV) {
    console.error(`Firestore ${collectionName} sync failure:`, JSON.stringify(diagnostic));
  }
  return { synced: false, error: message, code };
}

export async function createLeadInFirestore(
  submission: EnquirySubmission,
  currentUser?: User | null
): Promise<SubmissionSyncResult> {
  try {
    await auth.authStateReady();
  } catch {
    // Proceed cleanly if authStateReady is unavailable in test environments
  }

  // Always prefer authoritative Firebase Auth SDK currentUser so userId === request.auth.uid in rules
  const authoritativeUser = auth.currentUser || currentUser || null;
  const payload = sanitizeLeadForFirestore(
    submission,
    authoritativeUser?.uid || null,
    authoritativeUser?.email || null
  );

  try {
    await setDoc(doc(db, 'leads', String(payload.id)), payload);
    return { synced: true };
  } catch (error) {
    return logSubmissionDiagnostic('leads', String(payload.id), payload, error);
  }
}

export async function createAdminLeadInFirestore(
  actor: AdminActor,
  submission: EnquirySubmission
): Promise<SubmissionSyncResult> {
  const payload = sanitizeAdminLeadForFirestore(submission, actor.uid, actor.email);
  try {
    await setDoc(doc(db, 'leads', String(payload.id)), payload);
    await logAdminActivity(actor, {
      action: 'ADMIN_CREATE_LEAD',
      targetCollection: 'leads',
      targetId: String(payload.id),
      targetLabel: `${payload.name} (${payload.organization})`,
      details: `Logged ${payload.type === 'demo_request' ? 'demo request' : 'enquiry'} (${payload.status}) via Admin Command Center.`,
    });
    return { synced: true };
  } catch (error) {
    return logSubmissionDiagnostic('leads', String(payload.id), payload, error);
  }
}

export async function createPartnerInFirestore(
  submission: PartnerSubmission,
  currentUser?: User | null
): Promise<SubmissionSyncResult> {
  try {
    await auth.authStateReady();
  } catch {
    // Proceed cleanly
  }

  const authoritativeUser = auth.currentUser || currentUser || null;
  const payload = sanitizePartnerForFirestore(
    submission,
    authoritativeUser?.uid || null,
    authoritativeUser?.email || null
  );

  try {
    await setDoc(doc(db, 'partners', String(payload.id)), payload);
    return { synced: true };
  } catch (error) {
    return logSubmissionDiagnostic('partners', String(payload.id), payload, error);
  }
}

/* ---------- Real-Time User & Officer Session Tracking ---------- */

export async function recordAdminSessionLogin(
  adminDoc: AdminMember,
  user: User,
  emitAuditLog = true
): Promise<AdminMember> {
  const nowIso = new Date().toISOString();
  const prevLogins = Array.isArray(adminDoc.loginHistory) ? adminDoc.loginHistory : [];
  const nextLogins = emitAuditLog ? [nowIso, ...prevLogins].slice(0, 25) : prevLogins;

  const patch: Record<string, unknown> = {
    uid: deleteField(),
    isOnline: true,
    lastLoginAt: emitAuditLog ? nowIso : adminDoc.lastLoginAt || nowIso,
    loginHistory: nextLogins,
    updatedAt: nowIso,
  };

  try {
    await updateDoc(doc(db, 'admins', user.uid), patch);
    if (emitAuditLog && adminDoc.role !== 'hr_admin') {
      await logAdminActivity(
        {
          uid: user.uid,
          email: user.email || adminDoc.email,
          role: adminDoc.role,
        },
        {
          action: 'ADMIN_LOGIN',
          targetCollection: 'admins',
          targetId: user.uid,
          targetLabel: user.email || adminDoc.email,
          details: `Officer (${adminDoc.role}) signed in.`,
        }
      );
    }
    return {
      ...adminDoc,
      isOnline: true,
      lastLoginAt: patch.lastLoginAt as string,
      loginHistory: nextLogins,
      updatedAt: nowIso,
    };
  } catch (err) {
    console.warn('Could not update admin login presence:', err);
    return adminDoc;
  }
}

export async function recordAdminSessionLogout(
  adminDoc: AdminMember | null,
  user: User
): Promise<void> {
  const nowIso = new Date().toISOString();
  try {
    const adminRef = doc(db, 'admins', user.uid);
    const snap = adminDoc ? null : await getDoc(adminRef);
    const resolved = adminDoc || (snap?.exists() ? (snap.data() as AdminMember) : null);
    if (!resolved || !resolved.active) return;

    const prevLogouts = Array.isArray(resolved.logoutHistory) ? resolved.logoutHistory : [];
    const nextLogouts = [nowIso, ...prevLogouts].slice(0, 25);

    await updateDoc(adminRef, {
      isOnline: false,
      lastLogoutAt: nowIso,
      logoutHistory: nextLogouts,
      updatedAt: nowIso,
    });

    if (resolved.role !== 'hr_admin') {
      await logAdminActivity(
        {
          uid: user.uid,
          email: user.email || resolved.email,
          role: resolved.role,
        },
        {
          action: 'ADMIN_LOGOUT',
          targetCollection: 'admins',
          targetId: user.uid,
          targetLabel: user.email || resolved.email,
          details: `Officer (${resolved.role}) signed out.`,
        }
      );
    }
  } catch (err) {
    console.warn('Could not record admin logout presence:', err);
  }
}

export async function recordUserSessionLogout(
  uid: string,
  prevLogoutHistory?: string[]
): Promise<void> {
  const nowIso = new Date().toISOString();
  try {
    const userRef = doc(db, 'users', uid);
    let existingHistory = prevLogoutHistory;
    if (!Array.isArray(existingHistory)) {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        existingHistory = data.logoutHistory;
      }
    }
    const nextLogouts = [nowIso, ...(Array.isArray(existingHistory) ? existingHistory : [])].slice(
      0,
      25
    );
    await updateDoc(userRef, {
      isOnline: false,
      lastLogoutAt: nowIso,
      logoutHistory: nextLogouts,
      updatedAt: nowIso,
    });
  } catch (err) {
    console.warn('Could not record user logout presence:', err);
  }
}

/* ---------- Signed-In User Real-Time Subscriptions ---------- */

export function subscribeUserLeads(
  uid: string,
  onData: (leads: EnquirySubmission[], deletedIds: string[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const safeUid = (uid || '').trim();
  if (!safeUid) return () => {};
  const q = query(collection(db, 'leads'), where('userId', '==', safeUid));
  return onSnapshot(
    q,
    (snap) => {
      if (!auth.currentUser || auth.currentUser.uid !== safeUid) return;
      const active: EnquirySubmission[] = [];
      const deletedIds: string[] = [];
      snap.forEach((d) => {
        const item = { ...(d.data() as EnquirySubmission), id: d.id };
        if (item.deletedAt) {
          deletedIds.push(d.id);
        } else {
          active.push(item);
        }
      });
      active.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      onData(active, deletedIds);
    },
    (error) => {
      if (!auth.currentUser) return;
      console.warn('subscribeUserLeads error:', error);
      onError?.(error);
    }
  );
}

export function subscribeUserPartners(
  uid: string,
  onData: (partners: PartnerSubmission[], deletedIds: string[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const safeUid = (uid || '').trim();
  if (!safeUid) return () => {};
  const q = query(collection(db, 'partners'), where('userId', '==', safeUid));
  return onSnapshot(
    q,
    (snap) => {
      if (!auth.currentUser || auth.currentUser.uid !== safeUid) return;
      const active: PartnerSubmission[] = [];
      const deletedIds: string[] = [];
      snap.forEach((d) => {
        const item = { ...(d.data() as PartnerSubmission), id: d.id };
        if (item.deletedAt) {
          deletedIds.push(d.id);
        } else {
          active.push(item);
        }
      });
      active.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      onData(active, deletedIds);
    },
    (error) => {
      if (!auth.currentUser) return;
      console.warn('subscribeUserPartners error:', error);
      onError?.(error);
    }
  );
}

/* ---------- Admin Real-Time Subscriptions ---------- */

export function subscribeAdminLeads(
  onData: (items: EnquirySubmission[], lastDoc: QueryDocumentSnapshot<DocumentData> | null, hasMore: boolean) => void,
  pageSize = 100,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'leads'), orderBy('createdAt', 'desc'), limit(pageSize + 1));
  return onSnapshot(
    q,
    (snap) => {
      if (!auth.currentUser) return;
      const docs = snap.docs;
      const hasMore = docs.length > pageSize;
      const sliced = hasMore ? docs.slice(0, pageSize) : docs;
      const items = sliced.map((d) => ({ ...(d.data() as EnquirySubmission), id: d.id }));
      onData(items, sliced.length > 0 ? sliced[sliced.length - 1] : null, hasMore);
    },
    (err) => {
      if (!auth.currentUser) return;
      console.warn('subscribeAdminLeads error:', err);
      onError?.(err);
    }
  );
}

export function subscribeAdminPartners(
  onData: (items: PartnerSubmission[], lastDoc: QueryDocumentSnapshot<DocumentData> | null, hasMore: boolean) => void,
  pageSize = 100,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'partners'), orderBy('createdAt', 'desc'), limit(pageSize + 1));
  return onSnapshot(
    q,
    (snap) => {
      if (!auth.currentUser) return;
      const docs = snap.docs;
      const hasMore = docs.length > pageSize;
      const sliced = hasMore ? docs.slice(0, pageSize) : docs;
      const items = sliced.map((d) => ({ ...(d.data() as PartnerSubmission), id: d.id }));
      onData(items, sliced.length > 0 ? sliced[sliced.length - 1] : null, hasMore);
    },
    (err) => {
      if (!auth.currentUser) return;
      console.warn('subscribeAdminPartners error:', err);
      onError?.(err);
    }
  );
}

export function subscribeAdminUsers(
  onData: (items: UserProfile[], lastDoc: QueryDocumentSnapshot<DocumentData> | null, hasMore: boolean) => void,
  pageSize = 100,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(pageSize + 1));
  return onSnapshot(
    q,
    (snap) => {
      if (!auth.currentUser) return;
      const docs = snap.docs;
      const hasMore = docs.length > pageSize;
      const sliced = hasMore ? docs.slice(0, pageSize) : docs;
      const items = sliced.map((d) => ({ ...(d.data() as UserProfile), uid: d.id }));
      onData(items, sliced.length > 0 ? sliced[sliced.length - 1] : null, hasMore);
    },
    (err) => {
      if (!auth.currentUser) return;
      console.warn('subscribeAdminUsers error:', err);
      onError?.(err);
    }
  );
}

export function subscribeAdminLogs(
  onData: (items: ActivityLogEntry[], lastDoc: QueryDocumentSnapshot<DocumentData> | null, hasMore: boolean) => void,
  pageSize = 50,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'activity_logs'), orderBy('createdAt', 'desc'), limit(pageSize + 1));
  return onSnapshot(
    q,
    (snap) => {
      if (!auth.currentUser) return;
      const docs = snap.docs;
      const hasMore = docs.length > pageSize;
      const sliced = hasMore ? docs.slice(0, pageSize) : docs;
      const items = sliced.map((d) => ({ ...(d.data() as ActivityLogEntry), id: d.id }));
      onData(items, sliced.length > 0 ? sliced[sliced.length - 1] : null, hasMore);
    },
    (err) => {
      if (!auth.currentUser) return;
      console.warn('subscribeAdminLogs error:', err);
      onError?.(err);
    }
  );
}

export function subscribeAdminServices(onData: (items: ServiceDetail[]) => void): () => void {
  const q = query(collection(db, 'services'), orderBy('order', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      if (!snap.empty) {
        onData(snap.docs.map((d) => ({ ...(d.data() as ServiceDetail), id: d.id })));
      }
    },
    (err) => console.warn('subscribeAdminServices error:', err)
  );
}

export function subscribeAdminPortfolio(onData: (items: CaseStudy[]) => void): () => void {
  const q = query(collection(db, 'portfolio'), orderBy('order', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      if (!snap.empty) {
        onData(snap.docs.map((d) => ({ ...(d.data() as CaseStudy), id: d.id })));
      }
    },
    (err) => console.warn('subscribeAdminPortfolio error:', err)
  );
}

export function subscribeAdminsDirectory(
  onData: (items: AdminMember[]) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    collection(db, 'admins'),
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as AdminMember), uid: d.id })));
    },
    (err) => {
      console.warn('subscribeAdminsDirectory error:', err);
      onError?.(err);
    }
  );
}

export function subscribeEmailTemplates(
  onData: (cfg: EmailTemplatesConfig) => void
): () => void {
  return onSnapshot(
    doc(db, 'settings', 'email_templates'),
    (snap) => {
      if (snap.exists()) {
        onData(sanitizeEmailTemplatesConfig(snap.data() as Partial<EmailTemplatesConfig>));
      } else {
        onData(DEFAULT_EMAIL_TEMPLATES);
      }
    },
    () => {
      // Gracefully fall back to defaults if unauthenticated or offline
    }
  );
}

/* ---------- Public Subscriptions ---------- */

export function subscribePublishedServices(
  onData: (services: ServiceDetail[]) => void
): () => void {
  const q = query(
    collection(db, 'services'),
    where('published', '==', true),
    orderBy('order', 'asc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: ServiceDetail[] = [];
      snap.forEach((d) => {
        const item: ServiceDetail = { ...(d.data() as ServiceDetail), id: d.id };
        if (!item.deletedAt) list.push(item);
      });
      if (list.length > 0) {
        onData(list);
      }
    },
    () => {
      // Public visitors cleanly keep bundled SERVICES_DATA until seeded
    }
  );
}

export function subscribePublishedPortfolio(
  onData: (studies: CaseStudy[]) => void
): () => void {
  const q = query(
    collection(db, 'portfolio'),
    where('published', '==', true),
    orderBy('order', 'asc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: CaseStudy[] = [];
      snap.forEach((d) => {
        const item: CaseStudy = { ...(d.data() as CaseStudy), id: d.id };
        if (!item.deletedAt) list.push(item);
      });
      if (list.length > 0) {
        onData(list);
      }
    },
    () => {
      // Keep bundled CASE_STUDIES until seeded
    }
  );
}

export function subscribeSiteSettings(
  onData: (settings: SiteSettings) => void
): () => void {
  return onSnapshot(
    doc(db, 'settings', 'site'),
    (snap) => {
      if (snap.exists()) {
        const remote = snap.data() as Partial<SiteSettings>;
        onData({
          ...DEFAULT_SITE_SETTINGS,
          ...remote,
          socialLinks: {
            ...DEFAULT_SITE_SETTINGS.socialLinks,
            ...(remote.socialLinks || {}),
          },
          seo: {
            ...DEFAULT_SITE_SETTINGS.seo,
            ...(remote.seo || {}),
          },
        });
      }
    },
    () => {
      // Keep default site settings cleanly
    }
  );
}

/* ---------- Admin Mutations (Leads & Partners) ---------- */

export async function updateLeadRecord(
  actor: AdminActor,
  lead: EnquirySubmission,
  patch: Partial<EnquirySubmission>,
  actionLabel = 'UPDATE_LEAD'
): Promise<void> {
  const now = new Date().toISOString();
  const { syncStatus: _s1, syncError: _e1, ...cleanLead } = lead;
  const { syncStatus: _s2, syncError: _e2, ...cleanPatch } = patch;
  if ('priority' in cleanPatch && cleanPatch.priority !== undefined) {
    cleanPatch.priority = normalizeLeadPriority(cleanPatch.priority);
  }
  const updated = stripUndefinedFields({
    ...cleanLead,
    ...cleanPatch,
    updatedAt: now,
  });

  const detailParts: string[] = [];
  if (cleanPatch.status) detailParts.push(`Status -> ${cleanPatch.status}`);
  if (cleanPatch.priority) detailParts.push(`Priority -> ${cleanPatch.priority.toUpperCase()}`);
  const detailsText =
    detailParts.length > 0 ? detailParts.join(' · ') : 'Updated lead CRM fields';
  const resolvedAction =
    actionLabel === 'UPDATE_LEAD' && cleanPatch.priority && !cleanPatch.status
      ? 'UPDATE_LEAD_PRIORITY'
      : actionLabel;

  try {
    await setDoc(doc(db, 'leads', lead.id), updated);
    await logAdminActivity(actor, {
      action: resolvedAction,
      targetCollection: 'leads',
      targetId: lead.id,
      targetLabel: `${lead.name} (${lead.organization})`,
      details: detailsText,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leads/${lead.id}`);
  }
}

export async function softDeleteLeadRecord(
  actor: AdminActor,
  lead: EnquirySubmission
): Promise<void> {
  return updateLeadRecord(
    actor,
    lead,
    { deletedAt: new Date().toISOString() },
    'DELETE_LEAD'
  );
}

export async function hardDeleteLeadRecord(
  actor: AdminActor,
  lead: EnquirySubmission
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'leads', lead.id));
    await logAdminActivity(actor, {
      action: 'DELETE_LEAD',
      targetCollection: 'leads',
      targetId: lead.id,
      targetLabel: `${lead.name} (${lead.organization})`,
      details: 'Permanently deleted lead record from Firestore',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `leads/${lead.id}`);
  }
}

export async function hardDeletePartnerRecord(
  actor: AdminActor,
  partner: PartnerSubmission
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'partners', partner.id));
    await logAdminActivity(actor, {
      action: 'DELETE_PARTNER',
      targetCollection: 'partners',
      targetId: partner.id,
      targetLabel: `${partner.fullName} (${partner.organization})`,
      details: 'Permanently deleted partner application from Firestore',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `partners/${partner.id}`);
  }
}

export async function purgeAllLeadsFromFirestore(actor: AdminActor): Promise<number> {
  try {
    const snap = await getDocs(collection(db, 'leads'));
    if (snap.empty) return 0;

    const docChunks = chunkArray(snap.docs, 450);
    for (const chunk of docChunks) {
      const batch = writeBatch(db);
      for (const docSnap of chunk) {
        batch.delete(docSnap.ref);
      }
      await batch.commit();
    }

    const deletedCount = snap.docs.length;
    await logAdminActivity(actor, {
      action: 'PURGE_ALL_LEADS',
      targetCollection: 'leads',
      targetId: 'all',
      targetLabel: `Purged ${deletedCount} lead(s)`,
      details: `Permanently removed all ${deletedCount} test/existing lead documents from Firestore`,
    });
    return deletedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'leads');
    return 0;
  }
}

export async function purgeAllPartnersFromFirestore(actor: AdminActor): Promise<number> {
  try {
    const snap = await getDocs(collection(db, 'partners'));
    if (snap.empty) return 0;

    const docChunks = chunkArray(snap.docs, 450);
    for (const chunk of docChunks) {
      const batch = writeBatch(db);
      for (const docSnap of chunk) {
        batch.delete(docSnap.ref);
      }
      await batch.commit();
    }

    const deletedCount = snap.docs.length;
    await logAdminActivity(actor, {
      action: 'PURGE_ALL_PARTNERS',
      targetCollection: 'partners',
      targetId: 'all',
      targetLabel: `Purged ${deletedCount} partner application(s)`,
      details: `Permanently removed all ${deletedCount} test/existing partner documents from Firestore`,
    });
    return deletedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'partners');
    return 0;
  }
}

export async function purgeAllDemoSubmissionsFromFirestore(
  actor: AdminActor
): Promise<{ leadsDeleted: number; partnersDeleted: number }> {
  const leadsDeleted = await purgeAllLeadsFromFirestore(actor);
  const partnersDeleted = await purgeAllPartnersFromFirestore(actor);
  return { leadsDeleted, partnersDeleted };
}

export async function updatePartnerRecord(
  actor: AdminActor,
  partner: PartnerSubmission,
  patch: Partial<PartnerSubmission>,
  actionLabel = 'UPDATE_PARTNER'
): Promise<void> {
  const now = new Date().toISOString();
  const updated = stripUndefinedFields({
    ...partner,
    ...patch,
    updatedAt: now,
  });
  try {
    await setDoc(doc(db, 'partners', partner.id), updated);
    await logAdminActivity(actor, {
      action: actionLabel,
      targetCollection: 'partners',
      targetId: partner.id,
      targetLabel: `${partner.fullName} (${partner.organization})`,
      details: patch.status ? `Status -> ${patch.status}` : 'Updated partner application fields',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `partners/${partner.id}`);
  }
}

/* ---------- Admin Mutations (Services & Portfolio + Storage) ---------- */

export async function upsertServiceRecord(
  actor: AdminActor,
  service: ServiceDetail,
  isNew: boolean
): Promise<void> {
  const now = new Date().toISOString();
  const payload = stripUndefinedFields({
    ...service,
    order: typeof service.order === 'number' ? service.order : 99,
    published: service.published !== false,
    createdAt: service.createdAt || now,
    updatedAt: now,
    deletedAt: service.deletedAt ?? null,
  }) as ServiceDetail;

  try {
    await setDoc(doc(db, 'services', service.id), payload);
    await logAdminActivity(actor, {
      action: isNew ? 'CREATE_SERVICE' : 'UPDATE_SERVICE',
      targetCollection: 'services',
      targetId: service.id,
      targetLabel: service.title,
      details: `Published: ${payload.published}, Order: ${payload.order}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `services/${service.id}`);
  }
}

export async function swapServiceOrder(
  actor: AdminActor,
  first: ServiceDetail,
  second: ServiceDetail
): Promise<void> {
  const now = new Date().toISOString();
  const orderA = first.order ?? 1;
  const orderB = second.order ?? 2;
  const batch = writeBatch(db);
  batch.set(doc(db, 'services', first.id), stripUndefinedFields({ ...first, order: orderB, updatedAt: now }));
  batch.set(doc(db, 'services', second.id), stripUndefinedFields({ ...second, order: orderA, updatedAt: now }));
  try {
    await batch.commit();
    await logAdminActivity(actor, {
      action: 'REORDER_SERVICES',
      targetCollection: 'services',
      targetId: `${first.id},${second.id}`,
      targetLabel: `${first.title} <-> ${second.title}`,
      details: `Swapped display order (${orderA} <-> ${orderB})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'services/reorder');
  }
}

export async function deleteServiceRecord(
  actor: AdminActor,
  service: ServiceDetail
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'services', service.id));
    await logAdminActivity(actor, {
      action: 'DELETE_SERVICE',
      targetCollection: 'services',
      targetId: service.id,
      targetLabel: service.title,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `services/${service.id}`);
  }
}

async function optimizeCmsRasterBlob(
  file: File,
  verifiedMime: string
): Promise<{ blob: Blob; mimeType: string }> {
  if (
    verifiedMime === 'image/gif' ||
    file.size <= 350 * 1024 ||
    typeof window === 'undefined' ||
    typeof document === 'undefined'
  ) {
    return { blob: file, mimeType: verifiedMime };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objectUrl;
    });

    const maxEdge = 1600;
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { blob: file, mimeType: verifiedMime };
    ctx.drawImage(img, 0, 0, width, height);

    const targetMime = verifiedMime === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    const optimizedBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), targetMime, 0.84)
    );
    if (optimizedBlob && optimizedBlob.size > 0 && optimizedBlob.size < file.size) {
      return { blob: optimizedBlob, mimeType: optimizedBlob.type || targetMime };
    }
  } catch {
    // Keep original blob if canvas fails
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
  return { blob: file, mimeType: verifiedMime };
}

async function blobToRawBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function uploadCmsMediaImage(file: File, prefix: string): Promise<string> {
  if (!auth.currentUser?.uid) {
    throw new Error('Signed-in admin session is required to upload media.');
  }
  const { safeName, verifiedMime } = await assertValidUploadFile(file, { allowPdf: false });
  const { blob, mimeType } = await optimizeCmsRasterBlob(file, verifiedMime);
  if (blob.size > 680 * 1024) {
    throw new Error('Compressed image exceeds the 680 KB CMS Firestore asset limit. Please upload a smaller image.');
  }

  const inlineData = await blobToRawBase64(blob);
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60) || 'cms';
  const mediaId = `${safePrefix}_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
  const now = new Date().toISOString();

  await setDoc(doc(db, 'cmsMedia', mediaId), {
    id: mediaId,
    mimeType,
    inlineData,
    fileName: safeName,
    sizeBytes: blob.size,
    uploadedByUid: auth.currentUser.uid,
    createdAt: now,
  });

  return `/api/media/cms/${mediaId}`;
}

export async function uploadPortfolioImage(file: File, caseId: string): Promise<string> {
  return uploadCmsMediaImage(file, `portfolio_${caseId}`);
}

export async function upsertPortfolioRecord(
  actor: AdminActor,
  study: CaseStudy,
  isNew: boolean
): Promise<void> {
  const now = new Date().toISOString();
  const payload = stripUndefinedFields({
    ...study,
    order: typeof study.order === 'number' ? study.order : 99,
    published: study.published !== false,
    createdAt: study.createdAt || now,
    updatedAt: now,
    deletedAt: study.deletedAt ?? null,
  }) as CaseStudy;

  try {
    await setDoc(doc(db, 'portfolio', study.id), payload);
    await logAdminActivity(actor, {
      action: isNew ? 'CREATE_PORTFOLIO' : 'UPDATE_PORTFOLIO',
      targetCollection: 'portfolio',
      targetId: study.id,
      targetLabel: study.title,
      details: `Client: ${study.client}, Published: ${payload.published}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `portfolio/${study.id}`);
  }
}

export async function deletePortfolioRecord(
  actor: AdminActor,
  study: CaseStudy
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'portfolio', study.id));
    await logAdminActivity(actor, {
      action: 'DELETE_PORTFOLIO',
      targetCollection: 'portfolio',
      targetId: study.id,
      targetLabel: study.title,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `portfolio/${study.id}`);
  }
}

/* ---------- Users, Admins, Media, Site Settings, AI Config ---------- */

export async function setUserActiveStatus(
  actor: AdminActor,
  targetUser: UserProfile,
  active: boolean
): Promise<void> {
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      uid: deleteField(),
      active,
      updatedAt: now,
    });
    await logAdminActivity(actor, {
      action: active ? 'ACTIVATE_USER' : 'DEACTIVATE_USER',
      targetCollection: 'users',
      targetId: targetUser.uid,
      targetLabel: targetUser.email,
      details: `User account ${active ? 'activated' : 'deactivated'}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function deleteUserProfileRecord(
  actor: AdminActor,
  targetUser: UserProfile
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', targetUser.uid));
    await logAdminActivity(actor, {
      action: 'DELETE_USER',
      targetCollection: 'users',
      targetId: targetUser.uid,
      targetLabel: targetUser.email,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${targetUser.uid}`);
  }
}

export async function upsertAdminMember(
  actor: AdminActor,
  member: AdminMember,
  isNew: boolean
): Promise<void> {
  const now = new Date().toISOString();
  const payload = omitRedundantUid(
    stripUndefinedFields({
      ...member,
      createdAt: member.createdAt || now,
      updatedAt: now,
      createdBy: member.createdBy || actor.uid,
    }) as Record<string, unknown>
  );
  try {
    await setDoc(doc(db, 'admins', member.uid), payload);
    await logAdminActivity(actor, {
      action: isNew ? 'ADD_ADMIN' : 'UPDATE_ADMIN',
      targetCollection: 'admins',
      targetId: member.uid,
      targetLabel: `${member.email} (${member.role})`,
      details: `Active: ${member.active}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${member.uid}`);
  }
}

export async function removeAdminMember(
  actor: AdminActor,
  member: AdminMember
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', member.uid));
    await logAdminActivity(actor, {
      action: 'REMOVE_ADMIN',
      targetCollection: 'admins',
      targetId: member.uid,
      targetLabel: member.email,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${member.uid}`);
  }
}

export async function uploadSiteLogo(file: File): Promise<string> {
  return uploadCmsMediaImage(file, 'site_logo');
}

export async function uploadSeoOgImage(file: File): Promise<string> {
  return uploadCmsMediaImage(file, 'seo_og');
}

export async function saveSiteSettings(
  actor: AdminActor,
  settings: SiteSettings
): Promise<void> {
  const now = new Date().toISOString();
  const cleanSeo = sanitizeSiteSeoConfig(settings.seo, settings.siteName || DEFAULT_SITE_SETTINGS.siteName);
  const payload = stripUndefinedFields({
    ...settings,
    id: 'site',
    seo: cleanSeo,
    updatedAt: now,
    updatedBy: actor.email,
  }) as SiteSettings;
  try {
    await setDoc(doc(db, 'settings', 'site'), payload);
    await logAdminActivity(actor, {
      action: 'UPDATE_SITE_SETTINGS',
      targetCollection: 'settings',
      targetId: 'site',
      targetLabel: settings.siteName,
      details: 'Updated branding, contact info, social links, and SEO metadata.',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/site');
    throw error;
  }
}

export async function saveSiteSeoSettings(
  actor: AdminActor,
  currentSettings: SiteSettings,
  nextSeo: SiteSeoConfig
): Promise<SiteSettings> {
  const now = new Date().toISOString();
  const cleanSeo = sanitizeSiteSeoConfig(
    nextSeo,
    currentSettings.siteName || DEFAULT_SITE_SETTINGS.siteName
  );
  const payload = stripUndefinedFields({
    ...DEFAULT_SITE_SETTINGS,
    ...currentSettings,
    id: 'site' as const,
    seo: cleanSeo,
    updatedAt: now,
    updatedBy: actor.email,
  }) as SiteSettings;

  try {
    await setDoc(doc(db, 'settings', 'site'), payload);
    await logAdminActivity(actor, {
      action: 'UPDATE_SEO_METADATA',
      targetCollection: 'settings',
      targetId: 'site',
      targetLabel: cleanSeo.title || payload.siteName,
      details: `Updated live SEO title, meta description & OpenGraph tags (${cleanSeo.ogType || 'website'}, ${cleanSeo.twitterCard || 'summary_large_image'}).`,
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/site');
    throw error;
  }
}

export async function updateSiteOperationalControls(
  actor: AdminActor,
  currentSettings: SiteSettings,
  patch: Pick<SiteSettings, 'announcementBanner' | 'bookingsPaused' | 'bookingsPausedMessage'>
): Promise<SiteSettings> {
  const now = new Date().toISOString();
  const cleanBanner =
    patch.announcementBanner !== undefined
      ? sanitizeAnnouncementBanner(patch.announcementBanner)
      : sanitizeAnnouncementBanner(currentSettings.announcementBanner);
  const cleanPaused =
    patch.bookingsPaused !== undefined
      ? Boolean(patch.bookingsPaused)
      : Boolean(currentSettings.bookingsPaused);
  const cleanPausedMessage =
    patch.bookingsPausedMessage !== undefined
      ? sanitizeBookingsPausedMessage(patch.bookingsPausedMessage)
      : sanitizeBookingsPausedMessage(currentSettings.bookingsPausedMessage);

  const payload = stripUndefinedFields({
    ...DEFAULT_SITE_SETTINGS,
    ...currentSettings,
    id: 'site' as const,
    announcementBanner: cleanBanner,
    bookingsPaused: cleanPaused,
    bookingsPausedMessage: cleanPausedMessage,
    updatedAt: now,
    updatedBy: actor.email,
  }) as SiteSettings;

  try {
    await setDoc(doc(db, 'settings', 'site'), payload);
    await logAdminActivity(actor, {
      action: 'UPDATE_OPERATIONAL_CONTROLS',
      targetCollection: 'settings',
      targetId: 'site',
      targetLabel: cleanBanner.enabled
        ? `Broadcast Live: ${cleanBanner.message.slice(0, 60)}`
        : cleanPaused
        ? 'Public Bookings Paused'
        : 'Operational Controls Updated',
      details: `Banner enabled: ${cleanBanner.enabled} (${cleanBanner.variant}) | Public bookings paused: ${cleanPaused}`,
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/site');
    throw error;
  }
}

export async function saveEmailTemplates(
  actor: AdminActor,
  config: EmailTemplatesConfig
): Promise<EmailTemplatesConfig> {
  const payload = sanitizeEmailTemplatesConfig(config, actor.email);
  try {
    await setDoc(doc(db, 'settings', 'email_templates'), payload);
    await logAdminActivity(actor, {
      action: 'UPDATE_EMAIL_TEMPLATES',
      targetCollection: 'settings',
      targetId: 'email_templates',
      targetLabel: 'Lead Response Email Templates (New, Reviewed, Scheduled)',
      details: `Updated email templates: New ("${payload.templates.new.subject.slice(0, 50)}"), Reviewed ("${payload.templates.reviewed.subject.slice(0, 50)}")`,
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/email_templates');
    throw error;
  }
}

export async function logLeadEmailSent(
  actor: AdminActor,
  lead: Pick<EnquirySubmission, 'id' | 'name' | 'email' | 'organization'>,
  templateLabel: string,
  subject: string
): Promise<void> {
  await logAdminActivity(actor, {
    action: 'SEND_LEAD_EMAIL',
    targetCollection: 'leads',
    targetId: lead.id,
    targetLabel: `${lead.name} (${lead.organization || lead.email})`,
    details: `Composed "${templateLabel}" email to ${lead.email} — Subject: ${subject.slice(0, 140)}`,
  });
}

/* ---------- Backup & Restore ---------- */

export async function exportFullBackupSnapshot(
  actor: AdminActor,
  fallbackLeads: EnquirySubmission[] = [],
  fallbackPartners: PartnerSubmission[] = []
): Promise<BackupSnapshot> {
  const [servicesSnap, portfolioSnap, leadsSnap, partnersSnap, siteSnap] =
    await Promise.all([
      getDocs(collection(db, 'services')),
      getDocs(collection(db, 'portfolio')),
      getDocs(collection(db, 'leads')),
      getDocs(collection(db, 'partners')),
      getDoc(doc(db, 'settings', 'site')),
    ]);

  const services = servicesSnap.docs.map((d) => d.data() as ServiceDetail);
  const portfolio = portfolioSnap.docs.map((d) => d.data() as CaseStudy);
  const leads = leadsSnap.docs.map((d) => d.data() as EnquirySubmission);
  const partners = partnersSnap.docs.map((d) => d.data() as PartnerSubmission);

  const snapshot: BackupSnapshot = {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    exportedBy: actor.email,
    collections: {
      services: services.length > 0 ? services : SERVICES_DATA,
      portfolio: portfolio.length > 0 ? portfolio : CASE_STUDIES,
      settings: {
        site: siteSnap.exists() ? (siteSnap.data() as SiteSettings) : DEFAULT_SITE_SETTINGS,
      },
      leads: leads.length > 0 ? leads : fallbackLeads,
      partners: partners.length > 0 ? partners : fallbackPartners,
    },
  };

  try {
    await setDoc(doc(db, 'settings', 'backup_snapshot'), {
      id: 'backup_snapshot',
      snapshot,
      updatedAt: snapshot.exportedAt,
      updatedBy: actor.email,
    });
  } catch {
    // Non-fatal if snapshot exceeds 1MB; client still downloads JSON
  }

  await logAdminActivity(actor, {
    action: 'EXPORT_BACKUP_SNAPSHOT',
    targetCollection: 'settings',
    targetId: 'backup_snapshot',
    targetLabel: `Backup (${snapshot.collections.services.length} services, ${snapshot.collections.leads.length} leads)`,
  });

  return snapshot;
}

export async function restoreFromBackupSnapshot(
  actor: AdminActor,
  snapshot: BackupSnapshot
): Promise<{ restoredCount: number }> {
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  let count = 0;

  for (const svc of snapshot.collections.services || []) {
    batch.set(doc(db, 'services', svc.id), { ...svc, updatedAt: now });
    count += 1;
  }
  for (const study of snapshot.collections.portfolio || []) {
    batch.set(doc(db, 'portfolio', study.id), { ...study, updatedAt: now });
    count += 1;
  }
  if (snapshot.collections.settings?.site) {
    batch.set(doc(db, 'settings', 'site'), {
      ...snapshot.collections.settings.site,
      id: 'site',
      updatedAt: now,
      updatedBy: actor.email,
    });
    count += 1;
  }
  for (const lead of snapshot.collections.leads || []) {
    batch.set(doc(db, 'leads', lead.id), {
      ...lead,
      userId: lead.userId || actor.uid,
      updatedAt: now,
    });
    count += 1;
  }
  for (const partner of snapshot.collections.partners || []) {
    batch.set(doc(db, 'partners', partner.id), {
      ...partner,
      userId: partner.userId || actor.uid,
      updatedAt: now,
    });
    count += 1;
  }

  await batch.commit();
  await logAdminActivity(actor, {
    action: 'RESTORE_SNAPSHOT',
    targetCollection: 'all',
    targetLabel: `Restored ${count} documents from snapshot (${snapshot.exportedAt})`,
  });

  return { restoredCount: count };
}
