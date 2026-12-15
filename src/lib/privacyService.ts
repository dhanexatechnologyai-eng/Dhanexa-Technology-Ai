import { deleteUser, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase.ts';
import { AdminActor, logAdminActivity } from './adminService.ts';
import {
  DataPrivacyRequest,
  DataPrivacyRequestType,
  UserSettings,
} from '../types/index.ts';
import { DPDP_NOTICE_VERSION } from '../utils/dpdpCompliance.ts';

function makePrivacyRequestId(prefix: string): string {
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${Date.now()}-${rand}`;
}

/**
 * Subscribes to the signed-in Data Principal's own DPDP privacy & erasure tickets.
 * Bounded with limit(25) and matches Firestore rule `resource.data.userId == request.auth.uid`.
 */
export function subscribeUserPrivacyRequests(
  uid: string,
  onData: (items: DataPrivacyRequest[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const safeUid = (uid || '').trim();
  if (!safeUid) {
    onData([]);
    return () => {};
  }

  const q = query(
    collection(db, 'dataPrivacyRequests'),
    where('userId', '==', safeUid),
    limit(25)
  );

  return onSnapshot(
    q,
    (snap) => {
      if (!auth.currentUser || auth.currentUser.uid !== safeUid) return;
      const items: DataPrivacyRequest[] = [];
      snap.forEach((d) => {
        items.push({ ...(d.data() as DataPrivacyRequest), id: d.id });
      });
      items.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      onData(items);
    },
    (error) => {
      if (!auth.currentUser) return;
      onError?.(error);
    }
  );
}

/**
 * Super Admin live subscription to all DPDP data privacy, erasure, and self-deleted account requests.
 * Bounded with limit(maxItems) and matches Firestore rule `allow list: if isSuperAdmin()`.
 */
export function subscribeAdminPrivacyRequests(
  onData: (items: DataPrivacyRequest[]) => void,
  maxItems = 100,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'dataPrivacyRequests'),
    orderBy('createdAt', 'desc'),
    limit(maxItems)
  );

  return onSnapshot(
    q,
    (snap) => {
      if (!auth.currentUser) return;
      const items: DataPrivacyRequest[] = snap.docs.map((d) => ({
        ...(d.data() as DataPrivacyRequest),
        id: d.id,
      }));
      onData(items);
    },
    (err) => {
      if (!auth.currentUser) return;
      console.warn('subscribeAdminPrivacyRequests error:', err);
      onError?.(err);
    }
  );
}

/**
 * Super Admin status & resolution note update for a Data Principal privacy/erasure ticket.
 * Strictly updates only the fields permitted by firestore.rules.
 */
export async function updateDataPrivacyRequestStatus(
  actor: AdminActor,
  request: DataPrivacyRequest,
  patch: {
    status: DataPrivacyRequest['status'];
    resolutionNote?: string;
  }
): Promise<DataPrivacyRequest> {
  const now = new Date().toISOString();
  const isResolved = patch.status === 'completed' || patch.status === 'rejected';
  const cleanNote =
    patch.resolutionNote !== undefined
      ? patch.resolutionNote.trim().slice(0, 1000)
      : request.resolutionNote;

  const updatePayload: Record<string, unknown> = {
    status: patch.status,
    updatedAt: now,
  };
  if (cleanNote !== undefined) {
    updatePayload.resolutionNote = cleanNote;
  }
  if (isResolved) {
    updatePayload.resolvedByUid = actor.uid;
    updatePayload.resolvedAt = now;
  }

  try {
    await updateDoc(doc(db, 'dataPrivacyRequests', request.id), updatePayload);
    await logAdminActivity(actor, {
      action: 'UPDATE_PRIVACY_REQUEST',
      targetCollection: 'dataPrivacyRequests',
      targetId: request.id,
      targetLabel: `${request.userEmail} (${request.requestType})`,
      details: `Updated DPDP request status to ${patch.status}${cleanNote ? ` — ${cleanNote.slice(0, 180)}` : ''}`,
    });
    return {
      ...request,
      status: patch.status,
      ...(cleanNote !== undefined ? { resolutionNote: cleanNote } : {}),
      ...(isResolved ? { resolvedByUid: actor.uid, resolvedAt: now } : {}),
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `dataPrivacyRequests/${request.id}`);
    throw error;
  }
}

/**
 * Super Admin permanent deletion of a privacy/erasure ticket record.
 */
export async function deleteDataPrivacyRequest(
  actor: AdminActor,
  request: DataPrivacyRequest
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'dataPrivacyRequests', request.id));
    await logAdminActivity(actor, {
      action: 'DELETE_PRIVACY_REQUEST',
      targetCollection: 'dataPrivacyRequests',
      targetId: request.id,
      targetLabel: `${request.userEmail} (${request.requestType})`,
      details: 'Deleted DPDP privacy/erasure ticket from Firestore.',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `dataPrivacyRequests/${request.id}`);
    throw error;
  }
}

/**
 * Persists a tracked Data Principal request (erasure, consent withdrawal, correction, access, grievance)
 * under `dataPrivacyRequests/{reqId}` in compliance with India DPDP Act 2023 & DPDP Rules 2025.
 */
export async function submitDataPrivacyRequest(params: {
  user: User;
  requestType: DataPrivacyRequestType;
  details?: string;
}): Promise<DataPrivacyRequest> {
  const { user, requestType, details } = params;
  const now = new Date().toISOString();
  const id = makePrivacyRequestId('DPDP');
  const cleanEmail = (user.email || '').trim().toLowerCase();
  if (!cleanEmail) {
    throw new Error('A verified account email is required to log a privacy request.');
  }

  const payload: DataPrivacyRequest = {
    id,
    userId: user.uid,
    userEmail: cleanEmail,
    ...(user.displayName ? { userName: user.displayName.trim().slice(0, 160) } : {}),
    requestType,
    ...(details && details.trim() ? { details: details.trim().slice(0, 1500) } : {}),
    status: 'open',
    privacyNoticeVersion: DPDP_NOTICE_VERSION,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'dataPrivacyRequests', id), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `dataPrivacyRequests/${id}`);
    throw error;
  }
}

/**
 * DPDP Act 2023 Sec. 6(4): Withdraws non-essential marketing/communication consent
 * with one click, updates the user profile, and logs a verifiable audit record.
 */
export async function withdrawCommunicationConsent(
  user: User,
  currentSettings?: UserSettings
): Promise<string> {
  const now = new Date().toISOString();
  const nextSettings: UserSettings = {
    language: currentSettings?.language || 'english',
    theme: currentSettings?.theme || 'dark',
    timezone: currentSettings?.timezone || 'Asia/Kolkata (IST)',
    emailNotifications: false,
    whatsappAlerts: false,
    productUpdates: false,
  };

  try {
    await updateDoc(doc(db, 'users', user.uid), {
      settings: nextSettings,
      consentWithdrawnAt: now,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
  }

  await submitDataPrivacyRequest({
    user,
    requestType: 'consent_withdrawal',
    details: 'User withdrew optional email, WhatsApp, and product update communication consent via Account Privacy Controls.',
  });

  return now;
}

async function deleteUserOwnedCollectionDocs(
  collectionName: 'leads' | 'partners',
  uid: string
): Promise<number> {
  const snap = await getDocs(
    query(collection(db, collectionName), where('userId', '==', uid))
  );
  if (snap.empty) return 0;
  let deleted = 0;
  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 400) {
    const batch = writeBatch(db);
    const slice = docs.slice(i, i + 400);
    for (const d of slice) {
      batch.delete(d.ref);
      deleted++;
    }
    await batch.commit();
  }
  return deleted;
}

/**
 * DPDP Act 2023 Sec. 12: Executes self-service personal data erasure for customer accounts.
 * Logs a tracked erasure audit ticket, deletes owned leads/partners & user profile immediately,
 * and deletes the Firebase Authentication account when session recency permits.
 */
export async function executeCustomerDataErasure(
  user: User,
  reason?: string
): Promise<DataPrivacyRequest & { authDeleted?: boolean; requiresRecentLoginForAuth?: boolean }> {
  const ticket = await submitDataPrivacyRequest({
    user,
    requestType: 'erasure',
    details:
      reason?.trim() ||
      'Self-service Data Principal erasure executed from Account Portal. Owned enquiries, partner applications, and user profile deleted.',
  });

  // Delete owned leads and partner submissions first while auth token is active
  try {
    await Promise.all([
      deleteUserOwnedCollectionDocs('leads', user.uid),
      deleteUserOwnedCollectionDocs('partners', user.uid),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `leads_partners/${user.uid}`);
  }

  try {
    await deleteDoc(doc(db, 'users', user.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}`);
  }

  let authDeleted = false;
  let requiresRecentLoginForAuth = false;
  try {
    await deleteUser(user);
    authDeleted = true;
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (code === 'auth/requires-recent-login') {
      requiresRecentLoginForAuth = true;
    }
  }

  return {
    ...ticket,
    authDeleted,
    requiresRecentLoginForAuth,
  };
}
