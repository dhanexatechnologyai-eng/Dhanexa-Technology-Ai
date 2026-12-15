import { initializeApp, deleteApp } from 'firebase/app';
import {
  User,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  getAuth,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  verifyPasswordResetCode,
} from 'firebase/auth';
import {
  DocumentReference,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, db, OperationType, handleFirestoreError } from './firebase.ts';
import { AdminActor, logAdminActivity } from './adminService.ts';
import {
  AdminMember,
  AttendanceCorrectionRequest,
  AttendanceDayType,
  AttendanceRecord,
  DailyWorkReport,
  EarnedLeaveGrantCategory,
  EmployeeDocumentRecord,
  EmployeeInviteRecord,
  EmployeeRecord,
  LeaveApplication,
  LeaveQuotaGrant,
  PayslipRecord,
  ProfileUpdateRequest,
  ResignationRequest,
} from '../types/index.ts';
import {
  sanitizeEarnedLeaveBonus,
  validateEarnedLeaveGrantForm,
} from '../utils/employeePortalLogic.ts';
import { canAccessHr } from '../utils/adminLogic.ts';
import {
  analyzeEmployeeDocumentForCleanup,
  omitRedundantUid,
} from '../utils/accountProfileLogic.ts';
import {
  FOUNDER_EXECUTIVE_PROFILE,
  isFounderExecutiveEmail,
  isFounderExecutiveEmployee,
} from '../utils/founderConfig.ts';
import {
  buildEmployeeArchiveId,
  buildEmployeeArchivePayload,
  buildIstDateFromDateAndTime,
  canPermanentlyDeleteEmployee,
  EmployeeFormInput,
  filterVisibleLeaveApplications,
  getIstDateKey,
  getIstHourAndMinute,
  isDemoTestLeaveApplication,
  isHalfDayIstTime,
  LeaveFormInput,
  normalizeEmployeeId,
  resolveAttendanceDayType,
  sortEmployeesSerially,
  validateEmployeeForm,
  validateLeaveForm,
} from '../utils/hrLogic.ts';

function assertHrAccess(actor: AdminActor | null | undefined): asserts actor is AdminActor {
  if (!actor || !canAccessHr(actor.role)) {
    throw new Error('You do not have permission to manage HR records.');
  }
}

function generateTemporaryPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*';
  const length = 24;
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(length);
    window.crypto.getRandomValues(arr);
    return Array.from(arr, (n) => chars[n % chars.length]).join('');
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function normalizeTimestampToIso(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return null;
    }
  }
  if (
    typeof val === 'object' &&
    val !== null &&
    'seconds' in val &&
    typeof (val as { seconds: unknown }).seconds === 'number'
  ) {
    const secs = (val as { seconds: number }).seconds;
    const nanos =
      'nanoseconds' in val && typeof (val as { nanoseconds: unknown }).nanoseconds === 'number'
        ? (val as { nanoseconds: number }).nanoseconds
        : 0;
    const ms = secs * 1000 + Math.floor(nanos / 1_000_000);
    const dt = new Date(ms);
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  }
  if (typeof val === 'string') return val;
  return null;
}

function mapAttendanceDoc(id: string, data: Record<string, unknown>): AttendanceRecord {
  const punchInAt = normalizeTimestampToIso(data.punchInAt);
  const punchOutAt = normalizeTimestampToIso(data.punchOutAt);
  let workDate = String(data.workDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(workDate) && punchInAt) {
    const parsed = new Date(punchInAt);
    if (!Number.isNaN(parsed.getTime())) {
      workDate = getIstDateKey(parsed);
    }
  }
  const rawType =
    data.attendanceType === 'half_day' || data.attendanceType === 'full_day'
      ? data.attendanceType
      : undefined;
  const rawDayValue =
    typeof data.dayValue === 'number' && (data.dayValue === 0.5 || data.dayValue === 1)
      ? data.dayValue
      : undefined;

  const attendanceType = resolveAttendanceDayType({
    attendanceType: rawType,
    dayValue: rawDayValue,
    punchInAt,
  });
  const dayValue = punchInAt ? rawDayValue ?? (attendanceType === 'half_day' ? 0.5 : 1) : 0;

  return {
    id,
    employeeUid: String(data.employeeUid || ''),
    employeeId: String(data.employeeId || ''),
    workDate,
    punchInAt,
    punchOutAt,
    attendanceType,
    dayValue,
    createdAt: String(data.createdAt || ''),
    editedByUid: typeof data.editedByUid === 'string' ? data.editedByUid : undefined,
    editedAt: typeof data.editedAt === 'string' ? data.editedAt : undefined,
    editNote: typeof data.editNote === 'string' ? data.editNote : undefined,
  };
}

export function toFriendlyHrError(error: unknown, fallback: string): string {
  console.error('[HR Service Error]', error);
  const raw = error instanceof Error ? error.message : String(error || '');
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  if (code === 'auth/email-already-in-use' || raw.includes('email-already-in-use')) {
    return 'This email already has an account, use a different work email.';
  }
  if (code === 'auth/invalid-email' || raw.includes('invalid-email')) {
    return 'Please enter a valid work email address.';
  }
  if (code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/user-not-found') {
    return 'Incorrect email or password. Please try again.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a minute and try again.';
  }
  if (
    code === 'permission-denied' ||
    raw.includes('permission-denied') ||
    raw.includes('Missing or insufficient permissions')
  ) {
    if (raw.startsWith('{')) {
      try {
        const parsed = JSON.parse(raw) as { path?: string | null; operationType?: string };
        if (parsed.path?.startsWith('employeeArchives/')) {
          return 'Permission denied while saving employee archive in Firestore (employeeArchives). Please sign in again as Super Admin or HR Admin and retry.';
        }
        if (parsed.path?.startsWith('employees/')) {
          return 'Cannot permanently delete this employee. Ensure they are deactivated and do not hold an active Admin Portal role.';
        }
      } catch {
        // Fall through to generic permission message
      }
    }
    return 'You do not have permission for this action. Please sign in again or contact HR.';
  }
  if (
    raw.includes('Cannot permanently delete') ||
    raw.includes('Deactivate this employee') ||
    raw.includes('Revoke this user') ||
    raw.includes('session expired') ||
    raw.includes('already assigned') ||
    raw.includes('Employee ID')
  ) {
    return raw;
  }
  if (raw.includes('Quota exceeded')) {
    return 'Daily database limit reached. Please try again tomorrow.';
  }
  return fallback;
}

/* ==================== EMPLOYEE PROFILE & PROVISIONING ==================== */

export interface CreateEmployeeResult {
  ok: boolean;
  employee?: EmployeeRecord;
  invite?: EmployeeInviteRecord;
  linkedExistingAuth?: boolean;
  resetEmailSent?: boolean;
  error?: string;
  partialAuthCreated?: {
    uid: string;
    email: string;
  };
}

async function writeEmployeeProfileTransaction(
  actor: AdminActor,
  uid: string,
  normalized: NonNullable<ReturnType<typeof validateEmployeeForm>['normalized']>
): Promise<EmployeeRecord> {
  const empIdKey = normalizeEmployeeId(normalized.employeeId);
  const nowIso = new Date().toISOString();

  const employeeDoc: EmployeeRecord = {
    uid,
    employeeId: normalized.employeeId,
    fullName: normalized.fullName,
    email: normalized.email,
    phone: normalized.phone,
    department: normalized.department,
    designation: normalized.designation,
    joiningDate: normalized.joiningDate,
    active: true,
    createdAt: nowIso,
    updatedAt: nowIso,
    createdByUid: actor.uid,
  };

  await runTransaction(db, async (tx) => {
    const indexRef = doc(db, 'employeeIdIndex', empIdKey);
    const empRef = doc(db, 'employees', uid);

    const [indexSnap, empSnap] = await Promise.all([tx.get(indexRef), tx.get(empRef)]);

    if (indexSnap.exists()) {
      const existingData = indexSnap.data() as { employeeUid?: string };
      if (existingData.employeeUid !== uid) {
        throw new Error(`Employee ID ${normalized.employeeId} is already assigned to another employee.`);
      }
    }
    if (empSnap.exists()) {
      throw new Error('An employee profile already exists for this account.');
    }

    tx.set(indexRef, {
      employeeId: normalized.employeeId,
      employeeUid: uid,
      createdAt: nowIso,
    });
    tx.set(empRef, omitRedundantUid(employeeDoc as unknown as Record<string, unknown>));
  });

  return employeeDoc;
}

async function writeEmployeeInviteTransaction(
  actor: AdminActor,
  normalized: NonNullable<ReturnType<typeof validateEmployeeForm>['normalized']>
): Promise<EmployeeInviteRecord> {
  const empIdKey = normalizeEmployeeId(normalized.employeeId);
  const nowIso = new Date().toISOString();

  const inviteDoc: EmployeeInviteRecord = {
    employeeId: normalized.employeeId,
    fullName: normalized.fullName,
    email: normalized.email,
    phone: normalized.phone,
    department: normalized.department,
    designation: normalized.designation,
    joiningDate: normalized.joiningDate,
    active: true,
    createdAt: nowIso,
    updatedAt: nowIso,
    createdByUid: actor.uid,
  };

  await runTransaction(db, async (tx) => {
    const indexRef = doc(db, 'employeeIdIndex', empIdKey);
    const inviteRef = doc(db, 'employeeInvites', normalized.email);

    const [indexSnap, inviteSnap] = await Promise.all([tx.get(indexRef), tx.get(inviteRef)]);

    if (indexSnap.exists()) {
      throw new Error(`Employee ID ${normalized.employeeId} is already assigned to another employee.`);
    }
    if (inviteSnap.exists()) {
      throw new Error('This email already has a pending activation in this portal.');
    }

    tx.set(indexRef, {
      employeeId: normalized.employeeId,
      employeeUid: '',
      pendingEmail: normalized.email,
      createdAt: nowIso,
    });
    tx.set(inviteRef, inviteDoc);
  });

  return inviteDoc;
}

async function findExistingProjectUserUidByEmail(targetEmail: string): Promise<string | null> {
  const lower = targetEmail.trim().toLowerCase();
  if (!lower) return null;

  const exactSnap = await getDocs(
    query(collection(db, 'users'), where('email', '==', lower), limit(1))
  );
  if (!exactSnap.empty) {
    return exactSnap.docs[0].id;
  }

  // Fallback for mixed-case stored emails in users collection
  const allUsersSnap = await getDocs(query(collection(db, 'users'), limit(500)));
  const matched = allUsersSnap.docs.find((d) => {
    const emailVal = String((d.data() as { email?: unknown }).email || '').trim().toLowerCase();
    return emailVal === lower;
  });
  return matched ? matched.id : null;
}

export async function createEmployeeAccount(
  actor: AdminActor,
  input: EmployeeFormInput
): Promise<CreateEmployeeResult> {
  assertHrAccess(actor);

  const check = validateEmployeeForm(input);
  if (!check.isValid || !check.normalized) {
    const firstErr = Object.values(check.errors)[0] || 'Please check the employee details.';
    return { ok: false, error: firstErr };
  }

  const normalized = check.normalized;
  const empIdKey = normalizeEmployeeId(normalized.employeeId);

  // Pre-check uniqueness within THIS project's Firestore database first
  try {
    const [existingIdx, existingInvite, existingEmpSnap] = await Promise.all([
      getDoc(doc(db, 'employeeIdIndex', empIdKey)),
      getDoc(doc(db, 'employeeInvites', normalized.email)),
      getDocs(query(collection(db, 'employees'), where('email', '==', normalized.email), limit(1))),
    ]);

    if (existingIdx.exists()) {
      return {
        ok: false,
        error: `Employee ID ${normalized.employeeId} is already assigned to another employee.`,
      };
    }
    if (!existingEmpSnap.empty) {
      return {
        ok: false,
        error: 'This email is already added as an employee in this Dhanexa portal.',
      };
    }
    if (existingInvite.exists()) {
      return {
        ok: false,
        error: 'This email is already invited to this portal and awaiting their first sign-in at /employee.',
      };
    }
  } catch (err) {
    return {
      ok: false,
      error: toFriendlyHrError(err, 'Could not verify Employee ID or email. Please try again.'),
    };
  }

  // Create Auth account in an isolated secondary Firebase app so admin's own session stays active
  const secondaryAppName = `employee-provisioning-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
  const secondaryAuth = getAuth(secondaryApp);

  let createdUid = '';
  let alreadyExistsInSharedAuth = false;

  try {
    const tempPassword = generateTemporaryPassword();
    const cred = await createUserWithEmailAndPassword(
      secondaryAuth,
      normalized.email,
      tempPassword
    );
    createdUid = cred.user.uid;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (code === 'auth/email-already-in-use') {
      alreadyExistsInSharedAuth = true;
    } else {
      return {
        ok: false,
        error: toFriendlyHrError(err, 'Could not create the employee login account. Please try again.'),
      };
    }
  } finally {
    await signOut(secondaryAuth).catch(() => {});
    await deleteApp(secondaryApp).catch(() => {});
  }

  // Handle emails that already exist in Firebase Auth (e.g., used in another app like Solar on the same Firebase project, or an existing website user)
  if (alreadyExistsInSharedAuth) {
    // 1. If Super Admin, check if this user already has a profile in THIS project's users collection so we can link immediately
    if (actor.role === 'super_admin') {
      try {
        const existingUid = await findExistingProjectUserUidByEmail(normalized.email);
        if (existingUid) {
          const employee = await writeEmployeeProfileTransaction(actor, existingUid, normalized);
          await logAdminActivity(actor, {
            action: 'EMPLOYEE_JOINED',
            targetCollection: 'employees',
            targetId: employee.uid,
            targetLabel: `${employee.fullName} (${employee.employeeId})`,
            details: `Employee joined (linked existing user) | Joined: ${employee.joiningDate} | Email: ${employee.email} | Phone: ${employee.phone} | Dept: ${employee.department} | Role: ${employee.designation}`,
          });
          return {
            ok: true,
            employee,
            linkedExistingAuth: true,
            resetEmailSent: false,
          };
        }
      } catch (err) {
        console.warn('[HR Service] Could not auto-link from users collection, falling back to invite:', err);
      }
    }

    // 2. Otherwise, create a project-scoped invite in THIS Dhanexa database so the employee activates automatically on their first /employee sign-in
    try {
      const invite = await writeEmployeeInviteTransaction(actor, normalized);
      await logAdminActivity(actor, {
        action: 'EMPLOYEE_INVITED',
        targetCollection: 'employeeInvites',
        targetId: invite.email,
        targetLabel: `${invite.fullName} (${invite.employeeId})`,
        details: `Employee onboarding invite created | Joining Date: ${invite.joiningDate} | Email: ${invite.email} | Dept: ${invite.department} | Role: ${invite.designation}`,
      });
      return {
        ok: true,
        invite,
        linkedExistingAuth: true,
        resetEmailSent: false,
      };
    } catch (err) {
      return {
        ok: false,
        error: toFriendlyHrError(
          err,
          'Could not add this existing email to the Dhanexa portal. Please try again.'
        ),
      };
    }
  }

  // Brand-new Auth account: write employee profile + unique employeeId index atomically
  let employee: EmployeeRecord;
  try {
    employee = await writeEmployeeProfileTransaction(actor, createdUid, normalized);
  } catch (err) {
    return {
      ok: false,
      error: toFriendlyHrError(
        err,
        'The login account was created, but saving the employee profile did not finish. Use "Complete setup" to retry.'
      ),
      partialAuthCreated: {
        uid: createdUid,
        email: normalized.email,
      },
    };
  }

  // Trigger password-setup email via Firebase Auth for brand-new accounts
  let resetEmailSent = false;
  try {
    await sendEmployeePasswordReset(normalized.email);
    resetEmailSent = true;
  } catch (err) {
    console.error('[HR Service] Password reset email could not be sent:', err);
  }

  await logAdminActivity(actor, {
    action: 'EMPLOYEE_JOINED',
    targetCollection: 'employees',
    targetId: employee.uid,
    targetLabel: `${employee.fullName} (${employee.employeeId})`,
    details: `New employee account created | Joined: ${employee.joiningDate} | Email: ${employee.email} | Phone: ${employee.phone} | Dept: ${employee.department} | Role: ${employee.designation}`,
  });

  return { ok: true, employee, linkedExistingAuth: false, resetEmailSent };
}

export function subscribeEmployeeInvites(
  actor: AdminActor,
  onData: (invites: EmployeeInviteRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!canAccessHr(actor.role)) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    collection(db, 'employeeInvites'),
    (snap) => {
      const items = sortEmployeesSerially(
        snap.docs.map((d) => ({ ...(d.data() as EmployeeInviteRecord), email: d.id }))
      );
      onData(items);
    },
    (err) => {
      console.error('[HR Service] Employee invites listener error:', err);
      onError?.(err);
    }
  );
}

export async function cancelEmployeeInvite(
  actor: AdminActor,
  invite: EmployeeInviteRecord
): Promise<void> {
  assertHrAccess(actor);
  const empIdKey = normalizeEmployeeId(invite.employeeId);
  try {
    await runTransaction(db, async (tx) => {
      const inviteRef = doc(db, 'employeeInvites', invite.email.toLowerCase());
      const indexRef = doc(db, 'employeeIdIndex', empIdKey);
      const indexSnap = await tx.get(indexRef);
      tx.delete(inviteRef);
      if (indexSnap.exists()) {
        const idxData = indexSnap.data() as { employeeUid?: string; pendingEmail?: string };
        if (idxData.employeeUid === '' && idxData.pendingEmail === invite.email.toLowerCase()) {
          tx.delete(indexRef);
        }
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `employeeInvites/${invite.email}`);
    throw err;
  }
}

export async function activateEmployeeInviteFromExistingUser(
  actor: AdminActor,
  invite: EmployeeInviteRecord
): Promise<{ linked: boolean; employee?: EmployeeRecord; message: string }> {
  assertHrAccess(actor);
  if (actor.role !== 'super_admin') {
    return {
      linked: false,
      message: 'Only a Super Admin can link an existing portal user directly. Otherwise, the employee activates automatically on their first sign-in at /employee.',
    };
  }

  const lowerEmail = invite.email.trim().toLowerCase();
  const existingUid = await findExistingProjectUserUidByEmail(lowerEmail);
  if (!existingUid) {
    return {
      linked: false,
      message: `${invite.fullName} has not signed into this Dhanexa portal yet. Share the /employee login link — once they sign in with their password, their employee account will activate automatically.`,
    };
  }

  const empIdKey = normalizeEmployeeId(invite.employeeId);
  const nowIso = new Date().toISOString();
  const employeeDoc: EmployeeRecord = {
    uid: existingUid,
    employeeId: invite.employeeId,
    fullName: invite.fullName,
    email: lowerEmail,
    phone: invite.phone,
    department: invite.department,
    designation: invite.designation,
    joiningDate: invite.joiningDate,
    active: true,
    createdAt: invite.createdAt || nowIso,
    updatedAt: nowIso,
    createdByUid: actor.uid,
  };

  try {
    await runTransaction(db, async (tx) => {
      const inviteRef = doc(db, 'employeeInvites', lowerEmail);
      const indexRef = doc(db, 'employeeIdIndex', empIdKey);
      const empRef = doc(db, 'employees', existingUid);

      const [inviteSnap, indexSnap, empSnap] = await Promise.all([
        tx.get(inviteRef),
        tx.get(indexRef),
        tx.get(empRef),
      ]);

      if (!inviteSnap.exists()) {
        return;
      }
      if (empSnap.exists()) {
        throw new Error('This account is already registered as an employee.');
      }

      tx.set(empRef, omitRedundantUid(employeeDoc as unknown as Record<string, unknown>));
      if (indexSnap.exists()) {
        tx.update(indexRef, {
          employeeUid: existingUid,
          pendingEmail: '',
        });
      } else {
        tx.set(indexRef, {
          employeeId: invite.employeeId,
          employeeUid: existingUid,
          createdAt: nowIso,
        });
      }
      tx.delete(inviteRef);
    });

    await logAdminActivity(actor, {
      action: 'EMPLOYEE_JOINED',
      targetCollection: 'employees',
      targetId: employeeDoc.uid,
      targetLabel: `${employeeDoc.fullName} (${employeeDoc.employeeId})`,
      details: `Employee invite activated by Super Admin | Joined: ${employeeDoc.joiningDate} | Email: ${employeeDoc.email} | Phone: ${employeeDoc.phone} | Dept: ${employeeDoc.department} | Role: ${employeeDoc.designation}`,
    });

    return {
      linked: true,
      employee: employeeDoc,
      message: `${invite.fullName} is now linked and active in the Employee Portal.`,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `employees/${existingUid}`);
    throw err;
  }
}

export async function claimEmployeeInviteForSignedInUser(
  user: User
): Promise<EmployeeRecord | null> {
  const email = (user.email || '').trim().toLowerCase();
  if (!email) return null;

  const inviteRef = doc(db, 'employeeInvites', email);
  const inviteSnap = await getDoc(inviteRef);
  if (!inviteSnap.exists()) return null;

  const invite = inviteSnap.data() as EmployeeInviteRecord;
  if (!invite.active) return null;

  const nowIso = new Date().toISOString();
  let claimedDoc: EmployeeRecord | null = null;

  await runTransaction(db, async (tx) => {
    const empRef = doc(db, 'employees', user.uid);
    const [empSnap, freshInviteSnap] = await Promise.all([
      tx.get(empRef),
      tx.get(inviteRef),
    ]);

    if (empSnap.exists()) {
      claimedDoc = { ...(empSnap.data() as EmployeeRecord), uid: empSnap.id };
      return;
    }
    if (!freshInviteSnap.exists()) {
      return;
    }

    const freshInvite = freshInviteSnap.data() as EmployeeInviteRecord;
    if (!freshInvite.active) {
      return;
    }

    const empIdKey = normalizeEmployeeId(freshInvite.employeeId);
    const indexRef = doc(db, 'employeeIdIndex', empIdKey);
    const indexSnap = await tx.get(indexRef);

    const employeeDoc: EmployeeRecord = {
      uid: user.uid,
      employeeId: freshInvite.employeeId,
      fullName: freshInvite.fullName,
      email: freshInvite.email,
      phone: freshInvite.phone,
      department: freshInvite.department,
      designation: freshInvite.designation,
      joiningDate: freshInvite.joiningDate,
      active: true,
      createdAt: freshInvite.createdAt || nowIso,
      updatedAt: nowIso,
      createdByUid: freshInvite.createdByUid,
    };

    tx.set(empRef, omitRedundantUid(employeeDoc as unknown as Record<string, unknown>));
    if (indexSnap.exists()) {
      tx.update(indexRef, {
        employeeUid: user.uid,
        pendingEmail: '',
      });
    }
    tx.delete(inviteRef);
    claimedDoc = employeeDoc;
  });

  if (claimedDoc) {
    const joinedEmp = claimedDoc as EmployeeRecord;
    await logAdminActivity(
      {
        uid: user.uid,
        email,
        role: 'employee_staff',
      },
      {
        action: 'EMPLOYEE_JOINED',
        targetCollection: 'employees',
        targetId: joinedEmp.uid,
        targetLabel: `${joinedEmp.fullName} (${joinedEmp.employeeId})`,
        details: `Employee joined via first sign-in invite claim | Joined: ${joinedEmp.joiningDate} | Email: ${joinedEmp.email} | Dept: ${joinedEmp.department} | Role: ${joinedEmp.designation}`,
      }
    );
  }

  return claimedDoc;
}

export async function completeEmployeeProfileSetup(
  actor: AdminActor,
  uid: string,
  input: EmployeeFormInput
): Promise<CreateEmployeeResult> {
  assertHrAccess(actor);

  const check = validateEmployeeForm(input);
  if (!check.isValid || !check.normalized) {
    const firstErr = Object.values(check.errors)[0] || 'Please check the employee details.';
    return { ok: false, error: firstErr };
  }

  try {
    const employee = await writeEmployeeProfileTransaction(actor, uid, check.normalized);
    let resetEmailSent = false;
    try {
      await sendPasswordResetEmail(auth, check.normalized.email);
      resetEmailSent = true;
    } catch (err) {
      console.error('[HR Service] Password reset email retry failed:', err);
    }
    await logAdminActivity(actor, {
      action: 'EMPLOYEE_JOINED',
      targetCollection: 'employees',
      targetId: employee.uid,
      targetLabel: `${employee.fullName} (${employee.employeeId})`,
      details: `Employee setup completed | Joined: ${employee.joiningDate} | Email: ${employee.email} | Dept: ${employee.department} | Role: ${employee.designation}`,
    });
    return { ok: true, employee, resetEmailSent };
  } catch (err) {
    return {
      ok: false,
      error: toFriendlyHrError(err, 'Could not complete employee profile setup. Please try again.'),
      partialAuthCreated: {
        uid,
        email: check.normalized.email,
      },
    };
  }
}

export async function updateEmployeeProfileByHr(
  actor: AdminActor,
  existing: EmployeeRecord,
  patch: {
    fullName: string;
    email: string;
    phone: string;
    department: string;
    designation: string;
    joiningDate: string;
  }
): Promise<EmployeeRecord> {
  assertHrAccess(actor);

  const check = validateEmployeeForm({
    employeeId: existing.employeeId,
    ...patch,
  });
  if (!check.isValid || !check.normalized) {
    throw new Error(Object.values(check.errors)[0] || 'Please check the employee details.');
  }

  const nowIso = new Date().toISOString();
  const updated: EmployeeRecord = {
    ...existing,
    fullName: check.normalized.fullName,
    email: check.normalized.email,
    phone: check.normalized.phone,
    department: check.normalized.department,
    designation: check.normalized.designation,
    joiningDate: check.normalized.joiningDate,
    updatedAt: nowIso,
  };

  try {
    await updateDoc(doc(db, 'employees', existing.uid), {
      uid: deleteField(),
      fullName: updated.fullName,
      email: updated.email,
      phone: updated.phone,
      department: updated.department,
      designation: updated.designation,
      joiningDate: updated.joiningDate,
      updatedAt: nowIso,
    });
    return updated;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `employees/${existing.uid}`);
    throw err;
  }
}

export async function setEmployeeActiveStatus(
  actor: AdminActor,
  employee: EmployeeRecord,
  active: boolean
): Promise<void> {
  assertHrAccess(actor);
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'employees', employee.uid), {
      uid: deleteField(),
      active,
      updatedAt: nowIso,
    });
    await logAdminActivity(actor, {
      action: active ? 'EMPLOYEE_ACTIVATED' : 'EMPLOYEE_DEACTIVATED',
      targetCollection: 'employees',
      targetId: employee.uid,
      targetLabel: `${employee.fullName} (${employee.employeeId})`,
      details: active
        ? `Reactivated employee portal access for ${employee.fullName} (${employee.email}).`
        : `Deactivated employee portal access for ${employee.fullName} (${employee.email}).`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `employees/${employee.uid}`);
    throw err;
  }
}

async function deleteStoredEmployeeFileBestEffort(fileId: string): Promise<void> {
  if (!fileId) return;
  try {
    const fileRef = doc(db, 'employeeDocumentFiles', fileId);
    const snap = await getDoc(fileRef);
    if (snap.exists()) {
      const chunkCount = Number((snap.data() as { chunkCount?: unknown }).chunkCount || 0);
      if (chunkCount > 1) {
        await Promise.all(
          Array.from({ length: chunkCount }, (_, i) =>
            deleteDoc(doc(db, 'employeeDocumentFiles', fileId, 'chunks', `c_${i}`)).catch(() => {})
          )
        );
      }
      await deleteDoc(fileRef).catch(() => {});
    }
  } catch {
    // Best-effort binary file cleanup
  }
}

async function commitDeletesInBatches(refs: DocumentReference[]): Promise<number> {
  let deleted = 0;
  const CHUNK_SIZE = 400;
  for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
    const slice = refs.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const ref of slice) {
      batch.delete(ref);
    }
    try {
      await batch.commit();
      deleted += slice.length;
    } catch {
      for (const ref of slice) {
        try {
          await deleteDoc(ref);
          deleted += 1;
        } catch {
          // Best-effort orphan cleanup so remaining docs still purge
        }
      }
    }
  }
  return deleted;
}

export async function deleteEmployeePermanently(
  actor: AdminActor,
  employee: EmployeeRecord
): Promise<{ deletedRelatedCount: number; archiveId: string }> {
  assertHrAccess(actor);

  const check = canPermanentlyDeleteEmployee(
    employee,
    actor.uid,
    [],
    isFounderExecutiveEmployee(employee)
  );
  if (!check.allowed) {
    throw new Error(check.reason || 'This employee cannot be permanently deleted.');
  }

  if (actor.role === 'super_admin') {
    const adminSnap = await getDoc(doc(db, 'admins', employee.uid)).catch(() => null);
    if (adminSnap?.exists() && (adminSnap.data() as { active?: boolean }).active !== false) {
      throw new Error(
        'Revoke this user’s Admin Portal role first before permanently deleting their HR record.'
      );
    }
  }

  const activeAuthUser = auth.currentUser;
  if (!activeAuthUser) {
    throw new Error('Your admin session expired. Please sign in again and retry.');
  }
  const effectiveActor: AdminActor = {
    uid: activeAuthUser.uid,
    email: activeAuthUser.email || actor.email,
    role: actor.role,
  };

  // 1. Read the full current employee document + all linked HR records BEFORE deleting anything
  const empDocSnap = await getDoc(doc(db, 'employees', employee.uid)).catch(() => null);
  const rawFreshEmployee: EmployeeRecord = empDocSnap?.exists()
    ? { ...(empDocSnap.data() as EmployeeRecord), uid: employee.uid }
    : employee;
  const freshEmployee: EmployeeRecord = {
    ...rawFreshEmployee,
    createdAt:
      normalizeTimestampToIso(rawFreshEmployee.createdAt) ||
      String(rawFreshEmployee.joiningDate || '').trim(),
    updatedAt:
      normalizeTimestampToIso(rawFreshEmployee.updatedAt) ||
      String(rawFreshEmployee.joiningDate || '').trim(),
  };

  if (freshEmployee.active) {
    throw new Error('Deactivate this employee first before permanently deleting.');
  }

  const [
    docsSnap,
    resignSnap,
    attendanceSnap,
    leavesSnap,
    grantsSnap,
    payslipsSnap,
    correctionsSnap,
    profileReqSnap,
    reportsSnap,
    noticeReadsSnap,
    notifSnap,
  ] = await Promise.all([
    getDocs(query(collection(db, 'employeeDocuments'), where('employeeUid', '==', employee.uid))).catch(
      () => null
    ),
    getDocs(query(collection(db, 'resignationRequests'), where('employeeUid', '==', employee.uid))).catch(
      () => null
    ),
    getDocs(query(collection(db, 'attendance'), where('employeeUid', '==', employee.uid))).catch(
      () => null
    ),
    getDocs(query(collection(db, 'leaveApplications'), where('employeeUid', '==', employee.uid))).catch(
      () => null
    ),
    getDocs(query(collection(db, 'leaveQuotaGrants'), where('employeeUid', '==', employee.uid))).catch(
      () => null
    ),
    getDocs(query(collection(db, 'payslips'), where('employeeUid', '==', employee.uid))).catch(
      () => null
    ),
    getDocs(query(collection(db, 'attendanceCorrections'), where('employeeUid', '==', employee.uid))).catch(
      () => null
    ),
    getDocs(query(collection(db, 'profileUpdateRequests'), where('employeeUid', '==', employee.uid))).catch(
      () => null
    ),
    getDocs(query(collection(db, 'dailyReports'), where('employeeUid', '==', employee.uid))).catch(
      () => null
    ),
    getDocs(query(collection(db, 'employeeNoticeReads'), where('employeeUid', '==', employee.uid))).catch(
      () => null
    ),
    getDocs(query(collection(db, 'hrNotifications'), where('recipientUid', '==', employee.uid))).catch(
      () => null
    ),
  ]);

  const resignationItems: Array<ResignationRequest & { internalNotes?: string }> = [];
  if (resignSnap) {
    const notesSnaps = await Promise.all(
      resignSnap.docs.map((d) =>
        getDoc(doc(db, 'resignationRequests', d.id, 'hrPrivate', 'notes')).catch(() => null)
      )
    );
    resignSnap.docs.forEach((d, idx) => {
      const notesSnap = notesSnaps[idx];
      const internalNotes =
        notesSnap && notesSnap.exists()
          ? String((notesSnap.data() as { internalNotes?: unknown }).internalNotes || '')
          : '';
      resignationItems.push({
        ...(d.data() as ResignationRequest),
        id: d.id,
        ...(internalNotes ? { internalNotes } : {}),
      });
    });
  }

  const attendanceItems = attendanceSnap
    ? attendanceSnap.docs.map((d) => mapAttendanceDoc(d.id, d.data() as Record<string, unknown>))
    : [];
  const leaveItems = leavesSnap
    ? leavesSnap.docs.map((d) => ({ ...(d.data() as LeaveApplication), id: d.id }))
    : [];
  const grantItems = grantsSnap
    ? grantsSnap.docs.map((d) => ({ ...(d.data() as LeaveQuotaGrant), id: d.id }))
    : [];
  const payslipItems = payslipsSnap
    ? payslipsSnap.docs.map((d) => ({ ...(d.data() as PayslipRecord), id: d.id }))
    : [];
  const documentItems = docsSnap
    ? docsSnap.docs.map((d) => ({ ...(d.data() as EmployeeDocumentRecord), id: d.id }))
    : [];
  const correctionItems = correctionsSnap
    ? correctionsSnap.docs.map((d) => ({ ...(d.data() as AttendanceCorrectionRequest), id: d.id }))
    : [];
  const profileReqItems = profileReqSnap
    ? profileReqSnap.docs.map((d) => ({ ...(d.data() as ProfileUpdateRequest), id: d.id }))
    : [];
  const reportItems = reportsSnap
    ? reportsSnap.docs.map((d) => ({ ...(d.data() as DailyWorkReport), id: d.id }))
    : [];

  // 2. Write immutable join/exit + HR history archive in Firestore BEFORE removing anything from portals
  const leftAtIso = new Date().toISOString();
  const archiveId = buildEmployeeArchiveId(freshEmployee.employeeId);
  const archivePayload = buildEmployeeArchivePayload({
    archiveId,
    employee: freshEmployee,
    actor: effectiveActor,
    leftAtIso,
    attendance: attendanceItems,
    leaves: leaveItems,
    leaveGrants: grantItems,
    payslips: payslipItems,
    resignations: resignationItems,
    documents: documentItems,
    corrections: correctionItems,
    profileUpdates: profileReqItems,
    dailyReports: reportItems,
  });

  try {
    await setDoc(doc(db, 'employeeArchives', archiveId), archivePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `employeeArchives/${archiveId}`);
  }

  // 3. Remove active HR profile & free Employee ID inside an atomic transaction
  try {
    await runTransaction(db, async (tx) => {
      const empRef = doc(db, 'employees', employee.uid);
      const empSnap = await tx.get(empRef);
      const storedData = empSnap.exists() ? (empSnap.data() as Partial<EmployeeRecord>) : null;

      if (storedData && storedData.active !== false) {
        throw new Error('Deactivate this employee first before permanently deleting.');
      }

      const empIdKey = normalizeEmployeeId(storedData?.employeeId || employee.employeeId);
      const indexRef = empIdKey ? doc(db, 'employeeIdIndex', empIdKey) : null;
      const indexSnap = indexRef ? await tx.get(indexRef) : null;

      if (empSnap.exists()) {
        tx.delete(empRef);
      }

      if (indexRef && indexSnap?.exists()) {
        const idxData = indexSnap.data() as { employeeUid?: string };
        if (idxData.employeeUid === employee.uid) {
          tx.delete(indexRef);
        }
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `employees/${employee.uid}`);
  }

  // 4. Clean up active portal collections & binary file chunks (archive in employeeArchives remains preserved)
  const fileIdsToDelete = new Set<string>();
  const refsToDelete: DocumentReference[] = [];

  await deleteDoc(doc(db, 'resignationActiveLocks', employee.uid)).catch(() => {});

  if (docsSnap) {
    for (const d of docsSnap.docs) {
      const fileId = String((d.data() as { fileId?: unknown }).fileId || '').trim();
      if (fileId) fileIdsToDelete.add(fileId);
      refsToDelete.push(d.ref);
    }
  }

  if (resignSnap) {
    for (const d of resignSnap.docs) {
      const data = d.data() as {
        relievingLetterFileId?: unknown;
        experienceLetterFileId?: unknown;
      };
      const relId = String(data.relievingLetterFileId || '').trim();
      const expId = String(data.experienceLetterFileId || '').trim();
      if (relId) fileIdsToDelete.add(relId);
      if (expId) fileIdsToDelete.add(expId);
      // Delete hrPrivate notes first before removing the parent resignation doc
      refsToDelete.push(doc(db, 'resignationRequests', d.id, 'hrPrivate', 'notes'));
      refsToDelete.push(d.ref);
    }
  }

  for (const snap of [
    attendanceSnap,
    leavesSnap,
    grantsSnap,
    payslipsSnap,
    correctionsSnap,
    profileReqSnap,
    reportsSnap,
    noticeReadsSnap,
  ]) {
    if (!snap) continue;
    for (const d of snap.docs) {
      refsToDelete.push(d.ref);
    }
  }

  if (notifSnap) {
    for (const d of notifSnap.docs) {
      if ((d.data() as { recipientType?: unknown }).recipientType === 'employee') {
        refsToDelete.push(d.ref);
      }
    }
  }

  await Promise.all(Array.from(fileIdsToDelete, (fid) => deleteStoredEmployeeFileBestEffort(fid)));
  const deletedRelatedCount = await commitDeletesInBatches(refsToDelete);

  await logAdminActivity(effectiveActor, {
    action: 'PERMANENT_DELETE_EMPLOYEE',
    targetCollection: 'employees',
    targetId: employee.uid,
    targetLabel: `${freshEmployee.fullName} (${freshEmployee.employeeId})`,
    details: `Removed inactive employee (${freshEmployee.email}) from HR/Admin portal (${deletedRelatedCount} active HR records purged) and freed Employee ID ${freshEmployee.employeeId}. Full join/exit history archived in employeeArchives/${archiveId}.`,
  });

  return { deletedRelatedCount, archiveId };
}

export async function sendEmployeePasswordReset(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  const continueUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}/employee?resetVerified=1&email=${encodeURIComponent(cleanEmail)}`
      : undefined;

  if (continueUrl) {
    try {
      await sendPasswordResetEmail(auth, cleanEmail, { url: continueUrl });
      return;
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
        await sendPasswordResetEmail(auth, cleanEmail);
        return;
      }
      throw err;
    }
  }

  await sendPasswordResetEmail(auth, cleanEmail);
}

/**
 * Verifies a Firebase password reset out-of-band code (?mode=resetPassword&oobCode=...)
 * and returns the verified email address associated with the reset link.
 */
export async function verifyEmployeePasswordResetCode(oobCode: string): Promise<string> {
  const verifiedEmail = await verifyPasswordResetCode(auth, oobCode.trim());
  return verifiedEmail.trim().toLowerCase();
}

/**
 * Completes a verified Firebase password reset, signs the employee in immediately,
 * and cross-references + promotes any pending employeeInvites/{email} record into employees/{uid}.
 */
export async function completeVerifiedPasswordResetAndActivate(
  oobCode: string,
  newPassword: string
): Promise<{ email: string; employee: EmployeeRecord | null }> {
  const verifiedEmail = await verifyEmployeePasswordResetCode(oobCode);
  await confirmPasswordReset(auth, oobCode.trim(), newPassword);
  const cred = await signInWithEmailAndPassword(auth, verifiedEmail, newPassword);
  const claimed = await claimEmployeeInviteForSignedInUser(cred.user);
  return { email: verifiedEmail, employee: claimed };
}

/**
 * Real-time client-side Firebase trigger that continuously monitors employeeInvites/{email}
 * for the currently signed-in user and automatically promotes them into employees/{uid}
 * whenever a pending invite exists or is created.
 */
export function subscribePendingInviteAutoClaim(
  user: User,
  onClaimed?: (employee: EmployeeRecord) => void
): () => void {
  const email = (user.email || '').trim().toLowerCase();
  if (!email) return () => {};

  let claiming = false;
  return onSnapshot(
    doc(db, 'employeeInvites', email),
    (snap) => {
      if (!snap.exists() || claiming) return;
      const invite = snap.data() as EmployeeInviteRecord;
      if (!invite.active) return;
      claiming = true;
      claimEmployeeInviteForSignedInUser(user)
        .then((employee) => {
          if (employee) {
            onClaimed?.(employee);
          }
        })
        .catch((err) => {
          console.warn('[HR Service] Real-time invite auto-claim failed:', err);
        })
        .finally(() => {
          claiming = false;
        });
    },
    () => {
      // Ignore transient listener errors while auth state settles
    }
  );
}

export function subscribeOwnEmployeeProfile(
  uid: string,
  onData: (employee: EmployeeRecord | null) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    doc(db, 'employees', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ ...(snap.data() as EmployeeRecord), uid: snap.id });
    },
    (err) => {
      console.error('[HR Service] Own employee profile error:', err);
      onError?.(err);
    }
  );
}

export function subscribeAllEmployees(
  actor: AdminActor,
  onData: (employees: EmployeeRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!canAccessHr(actor.role)) {
    onData([]);
    return () => {};
  }
  const cleanedDocIds = new Set<string>();
  return onSnapshot(
    collection(db, 'employees'),
    (snap) => {
      const nowIso = new Date().toISOString();
      const items = sortEmployeesSerially(
        snap.docs.map((d) => {
          const raw = d.data() as Record<string, unknown>;
          if (!cleanedDocIds.has(d.id)) {
            const diff = analyzeEmployeeDocumentForCleanup(raw);
            if (diff.needsUpdate) {
              cleanedDocIds.add(d.id);
              const patch: Record<string, unknown> = {
                ...diff.fieldsPatch,
                updatedAt: nowIso,
              };
              if (diff.hasRedundantUid) {
                patch.uid = deleteField();
              }
              updateDoc(doc(db, 'employees', d.id), patch).catch((err) => {
                console.warn('[HR Service] Background employee cleanup skipped:', err);
              });
            }
          }
          return { ...(raw as unknown as EmployeeRecord), uid: d.id };
        })
      );
      onData(items);
    },
    (err) => {
      console.error('[HR Service] Employees listener error:', err);
      onError?.(err);
    }
  );
}

/* ==================== ATTENDANCE ==================== */

export async function punchInToday(employee: EmployeeRecord): Promise<{
  workDate: string;
  attendanceType: AttendanceDayType;
  dayValue: number;
}> {
  const now = new Date();
  const workDate = getIstDateKey(now);
  const recordId = `${employee.uid}_${workDate}`;
  const initialType: AttendanceDayType = isHalfDayIstTime(now) ? 'half_day' : 'full_day';
  const initialValue = initialType === 'half_day' ? 0.5 : 1;

  const submitWith = async (attendanceType: AttendanceDayType, dayValue: number) => {
    await setDoc(doc(db, 'attendance', recordId), {
      employeeUid: employee.uid,
      employeeId: employee.employeeId,
      workDate,
      punchInAt: serverTimestamp(),
      punchOutAt: null,
      attendanceType,
      dayValue,
      createdAt: new Date().toISOString(),
    });
  };

  try {
    await submitWith(initialType, initialValue);
    return { workDate, attendanceType: initialType, dayValue: initialValue };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    // Handle minor clock skew right around the 12:00:00 PM IST server rule boundary
    const hm = getIstHourAndMinute(now);
    const nearNoon = Boolean(hm && ((hm.hour === 11 && hm.minute >= 58) || (hm.hour === 12 && hm.minute <= 2)));
    if (code === 'permission-denied' && nearNoon) {
      const existing = await getDoc(doc(db, 'attendance', recordId)).catch(() => null);
      if (!existing || !existing.exists()) {
        const retryType: AttendanceDayType = initialType === 'full_day' ? 'half_day' : 'full_day';
        const retryValue = retryType === 'half_day' ? 0.5 : 1;
        try {
          await submitWith(retryType, retryValue);
          return { workDate, attendanceType: retryType, dayValue: retryValue };
        } catch (retryErr) {
          handleFirestoreError(retryErr, OperationType.CREATE, `attendance/${recordId}`);
          throw retryErr;
        }
      }
    }
    handleFirestoreError(err, OperationType.CREATE, `attendance/${recordId}`);
    throw err;
  }
}

export async function punchOutToday(employee: EmployeeRecord, workDate: string): Promise<void> {
  const recordId = `${employee.uid}_${workDate}`;
  try {
    await updateDoc(doc(db, 'attendance', recordId), {
      punchOutAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `attendance/${recordId}`);
    throw err;
  }
}

export function subscribeMyAttendance(
  employeeUid: string,
  onData: (records: AttendanceRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'attendance'), where('employeeUid', '==', employeeUid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapAttendanceDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.workDate.localeCompare(a.workDate));
      onData(items);
    },
    (err) => {
      console.error('[HR Service] My attendance listener error:', err);
      onError?.(err);
    }
  );
}

export function subscribeAllAttendance(
  actor: AdminActor,
  onData: (records: AttendanceRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!canAccessHr(actor.role)) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    collection(db, 'attendance'),
    (snap) => {
      const items = snap.docs
        .map((d) => mapAttendanceDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.workDate.localeCompare(a.workDate));
      onData(items);
    },
    (err) => {
      console.error('[HR Service] All attendance listener error:', err);
      onError?.(err);
    }
  );
}

export async function hrCorrectAttendance(
  actor: AdminActor,
  params: {
    employee: EmployeeRecord;
    workDate: string;
    punchInHHMM: string;
    punchOutHHMM: string;
    attendanceTypeOverride?: AttendanceDayType;
    editNote?: string;
    existingRecord?: AttendanceRecord | null;
  }
): Promise<void> {
  assertHrAccess(actor);

  const punchInDate = buildIstDateFromDateAndTime(params.workDate, params.punchInHHMM);
  if (!punchInDate) {
    throw new Error('Please enter a valid Punch In time.');
  }

  let punchOutTimestamp: Timestamp | null = null;
  if (params.punchOutHHMM.trim()) {
    const punchOutDate = buildIstDateFromDateAndTime(params.workDate, params.punchOutHHMM);
    if (!punchOutDate) {
      throw new Error('Please enter a valid Punch Out time.');
    }
    if (punchOutDate.getTime() < punchInDate.getTime()) {
      throw new Error('Punch Out time cannot be earlier than Punch In time.');
    }
    punchOutTimestamp = Timestamp.fromDate(punchOutDate);
  }

  const attendanceType: AttendanceDayType =
    params.attendanceTypeOverride || (isHalfDayIstTime(punchInDate) ? 'half_day' : 'full_day');
  const dayValue = attendanceType === 'half_day' ? 0.5 : 1;

  const recordId = `${params.employee.uid}_${params.workDate}`;
  const nowIso = new Date().toISOString();
  const payload: Record<string, unknown> = {
    employeeUid: params.employee.uid,
    employeeId: params.employee.employeeId,
    workDate: params.workDate,
    punchInAt: Timestamp.fromDate(punchInDate),
    punchOutAt: punchOutTimestamp,
    attendanceType,
    dayValue,
    createdAt: params.existingRecord?.createdAt || nowIso,
    editedByUid: actor.uid,
    editedAt: nowIso,
  };
  const trimmedNote = (params.editNote || '').trim().slice(0, 300);
  if (trimmedNote) {
    payload.editNote = trimmedNote;
  }

  try {
    await setDoc(doc(db, 'attendance', recordId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `attendance/${recordId}`);
    throw err;
  }
}

/* ==================== LEAVE APPLICATIONS ==================== */

export async function submitLeaveApplication(
  employee: EmployeeRecord,
  input: LeaveFormInput
): Promise<LeaveApplication> {
  const check = validateLeaveForm(input);
  if (!check.isValid) {
    throw new Error(Object.values(check.errors)[0] || 'Please check your leave request details.');
  }

  const id = `LV-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const nowIso = new Date().toISOString();
  const record: LeaveApplication = {
    id,
    employeeUid: employee.uid,
    employeeId: employee.employeeId,
    employeeName: employee.fullName,
    leaveType: input.leaveType,
    startDate: input.startDate,
    endDate: input.endDate,
    days: check.days,
    reason: input.reason.trim(),
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, 'leaveApplications', id), record);
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `leaveApplications/${id}`);
    throw err;
  }
}

export async function cancelMyLeaveApplication(leaveId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'leaveApplications', leaveId), {
      status: 'cancelled',
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `leaveApplications/${leaveId}`);
    throw err;
  }
}

export async function hrReviewLeaveApplication(
  actor: AdminActor,
  leaveId: string,
  decision: 'approved' | 'rejected',
  reviewNote?: string
): Promise<void> {
  assertHrAccess(actor);
  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = {
    status: decision,
    reviewedByUid: actor.uid,
    reviewedAt: nowIso,
    updatedAt: nowIso,
  };
  const trimmed = (reviewNote || '').trim().slice(0, 500);
  if (trimmed) {
    patch.reviewNote = trimmed;
  } else {
    patch.reviewNote = '';
  }

  try {
    await updateDoc(doc(db, 'leaveApplications', leaveId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `leaveApplications/${leaveId}`);
    throw err;
  }
}

export async function hrDeleteLeaveApplication(
  actor: AdminActor,
  leaveId: string
): Promise<void> {
  assertHrAccess(actor);
  try {
    await deleteDoc(doc(db, 'leaveApplications', leaveId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `leaveApplications/${leaveId}`);
    throw err;
  }
}

const autoPurgedTestLeaveIds = new Set<string>();

export function subscribeMyLeaves(
  employeeUid: string,
  onData: (leaves: LeaveApplication[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'leaveApplications'), where('employeeUid', '==', employeeUid));
  return onSnapshot(
    q,
    (snap) => {
      const items = filterVisibleLeaveApplications(
        snap.docs.map((d) => ({ ...(d.data() as LeaveApplication), id: d.id }))
      ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (err) => {
      console.error('[HR Service] My leaves listener error:', err);
      onError?.(err);
    }
  );
}

export function subscribeAllLeaves(
  actor: AdminActor,
  onData: (leaves: LeaveApplication[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!canAccessHr(actor.role)) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    collection(db, 'leaveApplications'),
    (snap) => {
      const allItems = snap.docs.map((d) => ({ ...(d.data() as LeaveApplication), id: d.id }));

      // Permanently clean up the 4 legacy demo/test leave records from Firestore
      // while strictly preserving 0005 (Anil Kumar Nayak) and all real leaves.
      for (const item of allItems) {
        if (isDemoTestLeaveApplication(item) && !autoPurgedTestLeaveIds.has(item.id)) {
          autoPurgedTestLeaveIds.add(item.id);
          deleteDoc(doc(db, 'leaveApplications', item.id)).catch((err) => {
            autoPurgedTestLeaveIds.delete(item.id);
            console.warn('[HR Service] Deferred cleanup of demo leave failed:', item.id, err);
          });
        }
      }

      const visible = filterVisibleLeaveApplications(allItems).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      onData(visible);
    },
    (err) => {
      console.error('[HR Service] All leaves listener error:', err);
      onError?.(err);
    }
  );
}

/* ==================== HR EARNED LEAVE GRANTS & QUOTA ALLOCATION ==================== */

export async function hrAdjustEmployeeEarnedLeave(
  actor: AdminActor,
  params: {
    employee: EmployeeRecord;
    mode: 'add' | 'set';
    daysInput: string | number;
    category: EarnedLeaveGrantCategory;
    reason: string;
    actorDisplayName?: string;
  }
): Promise<LeaveQuotaGrant> {
  assertHrAccess(actor);

  const empRef = doc(db, 'employees', params.employee.uid);
  const grantId = `ELG-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const grantRef = doc(db, 'leaveQuotaGrants', grantId);
  const nowIso = new Date().toISOString();
  const currentYear = Number(getIstDateKey().slice(0, 4));
  const trimmedReason = String(params.reason || '').trim().slice(0, 300);
  const actorName = String(params.actorDisplayName || actor.email || 'HR Admin')
    .trim()
    .slice(0, 160);

  try {
    return await runTransaction(db, async (tx) => {
      const empSnap = await tx.get(empRef);
      if (!empSnap.exists()) {
        throw new Error('Employee record no longer exists.');
      }

      const rawEmp = empSnap.data() as Record<string, unknown>;
      const currentEarned = sanitizeEarnedLeaveBonus(rawEmp.earnedLeaveBonus);
      const check = validateEarnedLeaveGrantForm({
        employeeUid: params.employee.uid,
        mode: params.mode,
        currentEarnedLeave: currentEarned,
        daysInput: params.daysInput,
        category: params.category,
        reason: trimmedReason,
      });

      if (!check.isValid) {
        throw new Error(
          Object.values(check.errors)[0] || 'Please check the earned leave details.'
        );
      }

      const grantRecord: LeaveQuotaGrant = {
        id: grantId,
        employeeUid: params.employee.uid,
        employeeId: String(rawEmp.employeeId || params.employee.employeeId),
        employeeName: String(rawEmp.fullName || params.employee.fullName),
        daysDelta: check.daysDelta,
        resultingEarnedLeave: check.resultingEarnedLeave,
        category: params.category,
        reason: trimmedReason,
        year: currentYear,
        grantedAt: nowIso,
        grantedByUid: actor.uid,
        grantedByName: actorName,
      };

      tx.update(empRef, {
        earnedLeaveBonus: check.resultingEarnedLeave,
        earnedLeaveBonusNote: trimmedReason,
        earnedLeaveUpdatedAt: nowIso,
        earnedLeaveUpdatedByUid: actor.uid,
        updatedAt: nowIso,
      });

      tx.set(grantRef, grantRecord);
      return grantRecord;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `employees/${params.employee.uid}`);
    throw err;
  }
}

export function subscribeMyLeaveQuotaGrants(
  employeeUid: string,
  onData: (grants: LeaveQuotaGrant[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'leaveQuotaGrants'), where('employeeUid', '==', employeeUid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ ...(d.data() as LeaveQuotaGrant), id: d.id }))
        .sort((a, b) => b.grantedAt.localeCompare(a.grantedAt));
      onData(items);
    },
    (err) => {
      console.error('[HR Service] My leave quota grants listener error:', err);
      onError?.(err);
    }
  );
}

export function subscribeAllLeaveQuotaGrants(
  actor: AdminActor,
  onData: (grants: LeaveQuotaGrant[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!canAccessHr(actor.role)) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    collection(db, 'leaveQuotaGrants'),
    (snap) => {
      const items = snap.docs
        .map((d) => ({ ...(d.data() as LeaveQuotaGrant), id: d.id }))
        .sort((a, b) => b.grantedAt.localeCompare(a.grantedAt));
      onData(items);
    },
    (err) => {
      console.error('[HR Service] All leave quota grants listener error:', err);
      onError?.(err);
    }
  );
}

/* ==================== FOUNDER / CEO SUPER ADMIN & EMPLOYEE PROVISIONING ==================== */

/**
 * Ensures the verified Founder & CEO (Subhashish Dash, 0008, subhasishdash922@gmail.com)
 * is stored in Firestore as BOTH an active Super Admin (admins/{uid}) and an active
 * Employee (employees/{uid} + employeeIdIndex/0008) immediately upon sign-in.
 */
export async function ensureFounderSelfProvisioned(
  user: User
): Promise<{ adminDoc: AdminMember | null; employeeDoc: EmployeeRecord | null }> {
  if (!isFounderExecutiveEmail(user.email)) {
    return { adminDoc: null, employeeDoc: null };
  }

  const nowIso = new Date().toISOString();
  let adminDoc: AdminMember | null = null;
  let employeeDoc: EmployeeRecord | null = null;

  // 1. Ensure admins/{uid} has active super_admin role
  try {
    const adminRef = doc(db, 'admins', user.uid);
    const adminSnap = await getDoc(adminRef);
    if (adminSnap.exists()) {
      const existing = { ...(adminSnap.data() as AdminMember), uid: adminSnap.id };
      if (existing.role !== 'super_admin' || !existing.active) {
        const updatedAdmin: AdminMember = {
          ...existing,
          displayName: FOUNDER_EXECUTIVE_PROFILE.fullName,
          email: FOUNDER_EXECUTIVE_PROFILE.email,
          role: 'super_admin',
          active: true,
          isOnline: true,
          updatedAt: nowIso,
          lastLoginAt: nowIso,
        };
        await setDoc(adminRef, omitRedundantUid(updatedAdmin as unknown as Record<string, unknown>));
        adminDoc = updatedAdmin;
      } else {
        adminDoc = existing;
      }
    } else {
      const freshAdmin: AdminMember = {
        uid: user.uid,
        email: FOUNDER_EXECUTIVE_PROFILE.email,
        displayName: FOUNDER_EXECUTIVE_PROFILE.fullName,
        role: 'super_admin',
        active: true,
        isOnline: true,
        createdAt: nowIso,
        updatedAt: nowIso,
        lastLoginAt: nowIso,
        loginHistory: [nowIso],
        createdBy: user.uid,
      };
      await setDoc(adminRef, omitRedundantUid(freshAdmin as unknown as Record<string, unknown>));
      adminDoc = freshAdmin;
    }
  } catch (err) {
    console.warn('[Founder Provision] Could not sync Founder super_admin doc:', err);
  }

  // 2. Ensure employees/{uid} + employeeIdIndex/0008 exists so CEO can Punch In / Punch Out
  try {
    const empRef = doc(db, 'employees', user.uid);
    const empSnap = await getDoc(empRef);
    if (empSnap.exists()) {
      employeeDoc = { ...(empSnap.data() as EmployeeRecord), uid: empSnap.id };
    } else {
      // First claim any pending HR invite if Super Admin already queued it
      const claimed = await claimEmployeeInviteForSignedInUser(user);
      if (claimed) {
        employeeDoc = claimed;
      } else {
        const empIdKey = normalizeEmployeeId(FOUNDER_EXECUTIVE_PROFILE.employeeId);
        const indexRef = doc(db, 'employeeIdIndex', empIdKey);
        const inviteRef = doc(db, 'employeeInvites', FOUNDER_EXECUTIVE_PROFILE.email);

        await runTransaction(db, async (tx) => {
          const [freshEmp, freshIdx, freshInvite] = await Promise.all([
            tx.get(empRef),
            tx.get(indexRef),
            tx.get(inviteRef),
          ]);
          if (freshEmp.exists()) {
            employeeDoc = { ...(freshEmp.data() as EmployeeRecord), uid: freshEmp.id };
            return;
          }

          const newEmp: EmployeeRecord = {
            uid: user.uid,
            employeeId: FOUNDER_EXECUTIVE_PROFILE.employeeId,
            fullName: FOUNDER_EXECUTIVE_PROFILE.fullName,
            email: FOUNDER_EXECUTIVE_PROFILE.email,
            phone: FOUNDER_EXECUTIVE_PROFILE.phone,
            department: FOUNDER_EXECUTIVE_PROFILE.department,
            designation: FOUNDER_EXECUTIVE_PROFILE.designation,
            joiningDate: FOUNDER_EXECUTIVE_PROFILE.joiningDate,
            active: true,
            createdAt: nowIso,
            updatedAt: nowIso,
            createdByUid: user.uid,
          };

          tx.set(empRef, omitRedundantUid(newEmp as unknown as Record<string, unknown>));
          if (freshIdx.exists()) {
            const idxData = freshIdx.data() as { employeeUid?: string };
            if (!idxData.employeeUid) {
              tx.update(indexRef, { employeeUid: user.uid, pendingEmail: '' });
            }
          } else {
            tx.set(indexRef, {
              employeeId: FOUNDER_EXECUTIVE_PROFILE.employeeId,
              employeeUid: user.uid,
              createdAt: nowIso,
            });
          }
          if (freshInvite.exists()) {
            tx.delete(inviteRef);
          }
          employeeDoc = newEmp;
        });
      }
    }
  } catch (err) {
    console.warn('[Founder Provision] Could not sync Founder employee doc:', err);
  }

  return { adminDoc, employeeDoc };
}

/**
 * Idempotent Super Admin sync: ensures Subhashish Dash (0008, CEO & Founder) is saved in
 * Firestore HR records (and promoted to super_admin in admins/{uid} once linked to a UID)
 * so he appears right in the HR Employees section alongside 0004–0007.
 */
export async function ensureFounderProvisionedBySuperAdmin(
  actor: AdminActor,
  existingEmployees: EmployeeRecord[],
  existingInvites: EmployeeInviteRecord[]
): Promise<{ status: 'already_present' | 'created_employee' | 'created_invite' | 'skipped' }> {
  if (actor.role !== 'super_admin') {
    return { status: 'skipped' };
  }

  const nowIso = new Date().toISOString();
  const founderEmp = existingEmployees.find((emp) => isFounderExecutiveEmployee(emp));

  // Case 1: Already an active employee -> ensure admins/{uid} also has super_admin
  if (founderEmp) {
    try {
      const adminRef = doc(db, 'admins', founderEmp.uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        const superAdminDoc: AdminMember = {
          uid: founderEmp.uid,
          email: FOUNDER_EXECUTIVE_PROFILE.email,
          displayName: FOUNDER_EXECUTIVE_PROFILE.fullName,
          role: 'super_admin',
          active: true,
          createdAt: nowIso,
          updatedAt: nowIso,
          createdBy: actor.uid,
        };
        await setDoc(adminRef, omitRedundantUid(superAdminDoc as unknown as Record<string, unknown>));
      } else {
        const existingAdmin = adminSnap.data() as AdminMember;
        if (existingAdmin.role !== 'super_admin' || !existingAdmin.active) {
          await setDoc(
            adminRef,
            omitRedundantUid({
              ...existingAdmin,
              role: 'super_admin',
              active: true,
              updatedAt: nowIso,
            } as unknown as Record<string, unknown>)
          );
        }
      }
    } catch (err) {
      console.warn('[Founder Provision] Could not ensure Founder super_admin doc:', err);
    }
    return { status: 'already_present' };
  }

  // Case 2: Check if Subhashish Dash already has a users/{uid} document in Firestore
  let matchedUserUid: string | null = null;
  try {
    const usersSnap = await getDocs(
      query(collection(db, 'users'), where('email', '==', FOUNDER_EXECUTIVE_PROFILE.email), limit(1))
    );
    if (!usersSnap.empty) {
      matchedUserUid = usersSnap.docs[0].id;
    }
  } catch (err) {
    console.warn('[Founder Provision] User lookup skipped:', err);
  }

  if (matchedUserUid) {
    const uid = matchedUserUid;
    const empIdKey = normalizeEmployeeId(FOUNDER_EXECUTIVE_PROFILE.employeeId);
    const empRef = doc(db, 'employees', uid);
    const indexRef = doc(db, 'employeeIdIndex', empIdKey);
    const inviteRef = doc(db, 'employeeInvites', FOUNDER_EXECUTIVE_PROFILE.email);

    await runTransaction(db, async (tx) => {
      const [empSnap, indexSnap, inviteSnap] = await Promise.all([
        tx.get(empRef),
        tx.get(indexRef),
        tx.get(inviteRef),
      ]);
      if (!empSnap.exists()) {
        const employeeDoc: EmployeeRecord = {
          uid,
          employeeId: FOUNDER_EXECUTIVE_PROFILE.employeeId,
          fullName: FOUNDER_EXECUTIVE_PROFILE.fullName,
          email: FOUNDER_EXECUTIVE_PROFILE.email,
          phone: FOUNDER_EXECUTIVE_PROFILE.phone,
          department: FOUNDER_EXECUTIVE_PROFILE.department,
          designation: FOUNDER_EXECUTIVE_PROFILE.designation,
          joiningDate: FOUNDER_EXECUTIVE_PROFILE.joiningDate,
          active: true,
          createdAt: nowIso,
          updatedAt: nowIso,
          createdByUid: actor.uid,
        };
        tx.set(empRef, omitRedundantUid(employeeDoc as unknown as Record<string, unknown>));
      }
      if (indexSnap.exists()) {
        const idxData = indexSnap.data() as { employeeUid?: string };
        if (!idxData.employeeUid) {
          tx.update(indexRef, { employeeUid: uid, pendingEmail: '' });
        }
      } else {
        tx.set(indexRef, {
          employeeId: FOUNDER_EXECUTIVE_PROFILE.employeeId,
          employeeUid: uid,
          createdAt: nowIso,
        });
      }
      if (inviteSnap.exists()) {
        tx.delete(inviteRef);
      }
    });

    const adminRef = doc(db, 'admins', uid);
    const adminSnap = await getDoc(adminRef);
    if (!adminSnap.exists()) {
      await setDoc(
        adminRef,
        omitRedundantUid({
          email: FOUNDER_EXECUTIVE_PROFILE.email,
          displayName: FOUNDER_EXECUTIVE_PROFILE.fullName,
          role: 'super_admin',
          active: true,
          createdAt: nowIso,
          updatedAt: nowIso,
          createdBy: actor.uid,
        })
      );
    }

    return { status: 'created_employee' };
  }

  // Case 3: Pending invite already exists -> nothing more to create until first sign-in
  const existingInvite = existingInvites.find((inv) => isFounderExecutiveEmployee(inv));
  if (existingInvite) {
    return { status: 'already_present' };
  }

  // Case 4: Provision via standard createEmployeeAccount (creates Auth+Employee+Index, or Invite+Index if email already exists in shared Firebase project)
  const result = await createEmployeeAccount(actor, { ...FOUNDER_EXECUTIVE_PROFILE });
  if (result.ok && result.employee) {
    try {
      await setDoc(
        doc(db, 'admins', result.employee.uid),
        omitRedundantUid({
          email: FOUNDER_EXECUTIVE_PROFILE.email,
          displayName: FOUNDER_EXECUTIVE_PROFILE.fullName,
          role: 'super_admin',
          active: true,
          createdAt: nowIso,
          updatedAt: nowIso,
          createdBy: actor.uid,
        })
      );
    } catch (err) {
      console.warn('[Founder Provision] Could not attach super_admin role after create:', err);
    }
    return { status: 'created_employee' };
  }

  if (result.ok && result.invite) {
    return { status: 'created_invite' };
  }

  return { status: 'skipped' };
}

