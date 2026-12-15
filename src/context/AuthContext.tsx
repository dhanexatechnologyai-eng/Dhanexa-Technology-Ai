import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  User,
  browserPopupRedirectResolver,
  onAuthStateChanged,
  signInWithPopup,
  signOut as fbSignOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  updateProfile,
} from 'firebase/auth';
import { deleteField, doc, getDoc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import {
  auth,
  googleProvider,
  db,
  firebaseProjectId,
  testFirestoreConnection,
} from '../lib/firebase.ts';
import {
  recordAdminSessionLogin,
  recordAdminSessionLogout,
  recordUserSessionLogout,
} from '../lib/adminService.ts';
import {
  claimEmployeeInviteForSignedInUser,
  ensureFounderSelfProvisioned,
  subscribeOwnEmployeeProfile,
  subscribePendingInviteAutoClaim,
} from '../lib/hrService.ts';
import {
  AdminMember,
  AdminRole,
  EmployeeRecord,
  UserProfile,
  UserSettings,
} from '../types/index.ts';
import { resolveEffectiveAuthRole } from '../utils/adminLogic.ts';
import { omitRedundantUid } from '../utils/accountProfileLogic.ts';
import {
  buildPasswordResetContinueUrl,
  classifyGoogleSignInError,
  validatePasswordStrength,
} from '../utils/authResetLogic.ts';
import { createLoginAttemptGuard } from '../utils/securityUtils.ts';
import { isFounderExecutiveEmail } from '../utils/founderConfig.ts';
import { cleanPhoneNumber, extractTenDigitPhone, sanitizePhoneInput } from '../utils/leadValidation.ts';
import { clearCachedSessionHistory } from '../utils/userHistory.ts';

const loginAttemptGuard = createLoginAttemptGuard({
  maxFailures: 5,
  lockDurationMs: 5 * 60 * 1000,
  storageKey: 'dhanexa_auth_guard_v1',
});

async function callServerLoginGuard(
  action: 'check' | 'fail' | 'success',
  email: string
): Promise<{ allowed: boolean; waitSeconds?: number; error?: string }> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return { allowed: true };
  }
  try {
    const res = await fetch('/api/auth/login-guard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, email }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      allowed?: boolean;
      retryAfterSeconds?: number;
      error?: string;
    };
    if (res.status === 429 || data.allowed === false) {
      return {
        allowed: false,
        waitSeconds: Number(data.retryAfterSeconds) || 300,
        error: data.error,
      };
    }
    return { allowed: true };
  } catch {
    return { allowed: true };
  }
}

function normalizeOptionalUserPhone(raw?: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const ten = extractTenDigitPhone(trimmed) || sanitizePhoneInput(trimmed);
  return ten.length === 10 ? cleanPhoneNumber(ten) : '';
}

const DEFAULT_SETTINGS: UserSettings = {
  language: 'odia',
  theme: 'dark',
  emailNotifications: false,
  whatsappAlerts: false,
  productUpdates: false,
  timezone: 'Asia/Kolkata',
};

const ADMIN_SESSION_STORAGE_PREFIX = 'dhanexa_admin_session_logged_';

interface AuthContextType {
  user: User | null;
  userProfile: UserProfile | null;
  adminMember: AdminMember | null;
  adminRole: AdminRole | null;
  employeeProfile: EmployeeRecord | null;
  loading: boolean;
  isAdmin: boolean;
  isEmployee: boolean;
  bootstrapNeeded: boolean;
  accountDisabled: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, pass: string) => Promise<void>;
  registerWithEmail: (
    name: string,
    email: string,
    pass: string,
    organization?: string,
    phone?: string
  ) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  verifyResetCode: (oobCode: string) => Promise<string>;
  confirmPasswordResetWithCode: (oobCode: string, newPassword: string) => Promise<string>;
  logout: () => Promise<void>;
  updateUserSettings: (settings: Partial<UserSettings>) => Promise<void>;
  updateUserProfile: (profile: Partial<UserProfile>) => Promise<void>;
  refreshAdminState: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  userProfile: null,
  adminMember: null,
  adminRole: null,
  employeeProfile: null,
  loading: true,
  isAdmin: false,
  isEmployee: false,
  bootstrapNeeded: false,
  accountDisabled: false,
  signInWithGoogle: async () => {},
  signInWithEmail: async () => {},
  registerWithEmail: async () => {},
  sendPasswordReset: async () => {},
  verifyResetCode: async () => '',
  confirmPasswordResetWithCode: async () => '',
  logout: async () => {},
  updateUserSettings: async () => {},
  updateUserProfile: async () => {},
  refreshAdminState: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [adminMember, setAdminMember] = useState<AdminMember | null>(null);
  const [employeeProfile, setEmployeeProfile] = useState<EmployeeRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [bootstrapNeeded, setBootstrapNeeded] = useState(false);
  const [accountDisabled, setAccountDisabled] = useState(false);
  const googleSignInInFlightRef = useRef(false);

  const loadRoleAndBootstrapState = useCallback(
    async (
      currentUser: User
    ): Promise<{
      resolvedAdmin: AdminMember | null;
      resolvedEmployee: EmployeeRecord | null;
    }> => {
      let resolvedAdmin: AdminMember | null = null;
      let resolvedEmployee: EmployeeRecord | null = null;

      // 0. Verified Founder & CEO (Subhashish Dash, 0008): ensure both super_admin and employee records exist immediately
      if (isFounderExecutiveEmail(currentUser.email)) {
        try {
          const provisioned = await ensureFounderSelfProvisioned(currentUser);
          if (provisioned.adminDoc && provisioned.adminDoc.active) {
            resolvedAdmin = provisioned.adminDoc;
            setAdminMember(provisioned.adminDoc);
            setBootstrapNeeded(false);
          }
          if (provisioned.employeeDoc && provisioned.employeeDoc.active) {
            resolvedEmployee = provisioned.employeeDoc;
            setEmployeeProfile(provisioned.employeeDoc);
          }
        } catch (err) {
          if (import.meta.env.DEV) {
            console.warn('[AuthContext] Founder executive auto-provision warning:', err);
          }
        }
      }

      // 1. Resolve explicit admin role from admins/{uid}
      try {
        const adminSnap = await getDoc(doc(db, 'admins', currentUser.uid));
        if (adminSnap.exists()) {
          const data = { ...(adminSnap.data() as AdminMember), uid: adminSnap.id };
          if (data.active) {
            resolvedAdmin = data;
            setAdminMember(data);
            setBootstrapNeeded(false);

            const sessionKey = `${ADMIN_SESSION_STORAGE_PREFIX}${currentUser.uid}`;
            let alreadyLoggedThisTab = false;
            try {
              alreadyLoggedThisTab = sessionStorage.getItem(sessionKey) === '1';
            } catch {
              alreadyLoggedThisTab = false;
            }

            if (!alreadyLoggedThisTab || !data.isOnline) {
              try {
                sessionStorage.setItem(sessionKey, '1');
              } catch {
                // ignore storage restriction
              }
              const updatedAdmin = await recordAdminSessionLogin(
                data,
                currentUser,
                !alreadyLoggedThisTab
              );
              resolvedAdmin = updatedAdmin;
              setAdminMember(updatedAdmin);
            }
          }
        }
        if (!resolvedAdmin) {
          setAdminMember(null);
        }
      } catch {
        if (!resolvedAdmin) {
          setAdminMember(null);
        }
      }

      // 2. Synchronously resolve active employee record (and claim any pending invite BEFORE loading finishes)
      //    so first-time employees like Annada immediately receive their verified employee_staff role without flicker.
      try {
        const empSnap = await getDoc(doc(db, 'employees', currentUser.uid));
        if (empSnap.exists()) {
          const rawEmp = empSnap.data() as Record<string, unknown>;
          const empData = { ...(rawEmp as unknown as EmployeeRecord), uid: empSnap.id };
          if (Object.prototype.hasOwnProperty.call(rawEmp, 'uid')) {
            updateDoc(doc(db, 'employees', currentUser.uid), {
              uid: deleteField(),
              updatedAt: new Date().toISOString(),
            }).catch(() => {});
          }
          if (empData.active) {
            resolvedEmployee = empData;
            setEmployeeProfile(empData);
          } else if (!resolvedEmployee) {
            setEmployeeProfile(null);
          }
        } else if (currentUser.email) {
          const claimed = await claimEmployeeInviteForSignedInUser(currentUser);
          if (claimed && claimed.active) {
            resolvedEmployee = claimed;
            setEmployeeProfile(claimed);
          } else if (!resolvedEmployee) {
            setEmployeeProfile(null);
          }
        } else if (!resolvedEmployee) {
          setEmployeeProfile(null);
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.warn('[AuthContext] Employee role resolution warning:', err);
        }
        if (!resolvedEmployee) {
          setEmployeeProfile(null);
        }
      }

      // 3. Check whether initial super_admin bootstrap is still needed (only when neither admin nor employee)
      if (!resolvedAdmin && !resolvedEmployee) {
        try {
          const bootSnap = await getDoc(doc(db, 'settings', 'bootstrap'));
          setBootstrapNeeded(!bootSnap.exists());
        } catch {
          setBootstrapNeeded(false);
        }
      } else {
        setBootstrapNeeded(false);
      }

      return { resolvedAdmin, resolvedEmployee };
    },
    []
  );

  const refreshAdminState = useCallback(async () => {
    if (auth.currentUser) {
      await loadRoleAndBootstrapState(auth.currentUser);
    }
  }, [loadRoleAndBootstrapState]);

  // Real-time listeners on signed-in user's admin role, active employee record, and pending employee invite auto-claim
  useEffect(() => {
    if (!user?.uid) {
      setAdminMember(null);
      setEmployeeProfile(null);
      return;
    }

    const unsubAdmin = onSnapshot(
      doc(db, 'admins', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = { ...(snap.data() as AdminMember), uid: snap.id };
          if (data.active) {
            setAdminMember(data);
            setBootstrapNeeded(false);
            return;
          }
        }
        setAdminMember(null);
      },
      () => {
        // Regular non-admin users cannot read missing admins doc or permission-denied silently
      }
    );

    const unsubEmployee = subscribeOwnEmployeeProfile(
      user.uid,
      (emp) => {
        setEmployeeProfile(emp && emp.active ? emp : null);
      },
      () => {
        setEmployeeProfile(null);
      }
    );

    const unsubInviteAutoClaim = subscribePendingInviteAutoClaim(user, (claimed) => {
      if (claimed.active) {
        setEmployeeProfile(claimed);
      }
    });

    return () => {
      unsubAdmin();
      unsubEmployee();
      unsubInviteAutoClaim();
    };
  }, [user]);

  useEffect(() => {
    testFirestoreConnection();

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAccountDisabled(false);
      // Immediately clear previous identity's role state before loading new user's permissions
      setAdminMember(null);
      setEmployeeProfile(null);

      if (currentUser) {
        const { resolvedEmployee } = await loadRoleAndBootstrapState(currentUser);

        try {
          const userRef = doc(db, 'users', currentUser.uid);
          const snap = await getDoc(userRef);
          const nowIso = new Date().toISOString();

          if (!snap.exists()) {
            const initialProfile: UserProfile = {
              uid: currentUser.uid,
              email: currentUser.email || '',
              displayName:
                resolvedEmployee?.fullName ||
                currentUser.displayName ||
                currentUser.email?.split('@')[0] ||
                'Dhanexa User',
              photoURL: currentUser.photoURL || '',
              phone: resolvedEmployee?.phone
                ? normalizeOptionalUserPhone(resolvedEmployee.phone)
                : '',
              organization: resolvedEmployee ? 'Dhanexa Technologies' : '',
              designation: resolvedEmployee?.designation || '',
              role: 'user',
              active: true,
              isOnline: true,
              createdAt: nowIso,
              updatedAt: nowIso,
              lastLoginAt: nowIso,
              loginHistory: [nowIso],
              logoutHistory: [],
              deletedAt: null,
              settings: DEFAULT_SETTINGS,
            };
            await setDoc(userRef, omitRedundantUid(initialProfile as unknown as Record<string, unknown>));
            setUserProfile(initialProfile);
          } else {
            const rawExisting = snap.data() as Record<string, unknown>;
            const existingData: UserProfile = {
              ...(rawExisting as unknown as UserProfile),
              uid: snap.id,
            };
            if (existingData.active === false || existingData.deletedAt) {
              setAccountDisabled(true);
              setAdminMember(null);
              setUserProfile(null);
              await fbSignOut(auth);
              setUser(null);
              setLoading(false);
              return;
            }

            const prevHistory = Array.isArray(existingData.loginHistory)
              ? existingData.loginHistory
              : [];
            const nextHistory = [nowIso, ...prevHistory].slice(0, 25);

            const userSyncPatch: Record<string, unknown> = {
              isOnline: true,
              lastLoginAt: nowIso,
              updatedAt: nowIso,
              loginHistory: nextHistory,
              photoURL: currentUser.photoURL || existingData.photoURL || '',
            };
            if (Object.prototype.hasOwnProperty.call(rawExisting, 'uid')) {
              userSyncPatch.uid = deleteField();
            }
            if (resolvedEmployee) {
              if (resolvedEmployee.fullName) {
                userSyncPatch.displayName = resolvedEmployee.fullName;
              }
              const normPhone = normalizeOptionalUserPhone(resolvedEmployee.phone);
              if (normPhone) {
                userSyncPatch.phone = normPhone;
              }
              userSyncPatch.organization = 'Dhanexa Technologies';
              if (resolvedEmployee.designation) {
                userSyncPatch.designation = resolvedEmployee.designation;
              }
            }

            // Never include 'role' or 'active' in user self-update
            await updateDoc(userRef, userSyncPatch);

            setUserProfile({
              ...existingData,
              displayName:
                (userSyncPatch.displayName as string | undefined) || existingData.displayName,
              phone: (userSyncPatch.phone as string | undefined) ?? existingData.phone,
              organization:
                (userSyncPatch.organization as string | undefined) ?? existingData.organization,
              designation:
                (userSyncPatch.designation as string | undefined) ?? existingData.designation,
              isOnline: true,
              lastLoginAt: nowIso,
              updatedAt: nowIso,
              loginHistory: nextHistory,
              settings: existingData.settings || DEFAULT_SETTINGS,
            });
          }
        } catch (err) {
          if (import.meta.env.DEV) {
            console.warn('Could not sync user profile to Firestore:', err);
          }
          setUserProfile({
            uid: currentUser.uid,
            email: currentUser.email || '',
            displayName: currentUser.displayName || 'Dhanexa User',
            photoURL: currentUser.photoURL || '',
            role: 'user',
            active: true,
            isOnline: true,
            createdAt: new Date().toISOString(),
            lastLoginAt: new Date().toISOString(),
            settings: DEFAULT_SETTINGS,
          });
        }
      } else {
        clearCachedSessionHistory();
        setAdminMember(null);
        setEmployeeProfile(null);
        setUserProfile(null);
        setBootstrapNeeded(false);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [loadRoleAndBootstrapState]);

  const signInWithGoogle = async () => {
    if (googleSignInInFlightRef.current) {
      return;
    }
    googleSignInInFlightRef.current = true;
    setAccountDisabled(false);
    try {
      await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
    } catch (error: unknown) {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      const classified = classifyGoogleSignInError(error, host, firebaseProjectId);
      if (import.meta.env.DEV) {
        if (classified.isConfigurationError) {
          console.error(
            `[AuthContext] Google Sign-In configuration error (${classified.code}) on "${host}" for Firebase project "${firebaseProjectId}": ${classified.message}`
          );
        } else if (!classified.isUserCancellation) {
          console.warn('[AuthContext] Google Sign-In popup error:', error);
        }
      }
      throw error;
    } finally {
      googleSignInInFlightRef.current = false;
    }
  };

  const signInWithEmail = async (email: string, pass: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const gate = loginAttemptGuard.assertCanAttempt(cleanEmail);
    if (!gate.allowed) {
      const mins = Math.max(1, Math.ceil(gate.waitSeconds / 60));
      throw new Error(
        `Too many failed sign-in attempts for this account. Please wait ${mins} minute(s) or reset your password.`
      );
    }
    const serverGate = await callServerLoginGuard('check', cleanEmail);
    if (!serverGate.allowed) {
      const mins = Math.max(1, Math.ceil((serverGate.waitSeconds || 300) / 60));
      throw new Error(
        serverGate.error ||
          `Too many failed sign-in attempts. Please wait ${mins} minute(s) before trying again.`
      );
    }
    setAccountDisabled(false);
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, pass);
      loginAttemptGuard.recordSuccess(cleanEmail);
      void callServerLoginGuard('success', cleanEmail);
    } catch (err) {
      const outcome = loginAttemptGuard.recordFailure(cleanEmail);
      const serverOutcome = await callServerLoginGuard('fail', cleanEmail);
      if (outcome.locked || !serverOutcome.allowed) {
        const waitSec = Math.max(outcome.waitSeconds, serverOutcome.waitSeconds || 0);
        const mins = Math.max(1, Math.ceil(waitSec / 60));
        throw new Error(
          serverOutcome.error ||
            `Multiple failed sign-in attempts detected. Sign-in is temporarily paused for ${mins} minute(s) for security.`
        );
      }
      throw err;
    }
  };

  const registerWithEmail = async (
    name: string,
    email: string,
    pass: string,
    organization?: string,
    phone?: string
  ) => {
    const strength = validatePasswordStrength(pass);
    if (!strength.valid) {
      throw new Error(strength.error || 'Please choose a stronger password.');
    }
    setAccountDisabled(false);
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    if (cred.user) {
      await updateProfile(cred.user, { displayName: name });
      const userRef = doc(db, 'users', cred.user.uid);
      const nowIso = new Date().toISOString();
      const initialProfile: UserProfile = {
        uid: cred.user.uid,
        email,
        displayName: name,
        organization: organization || '',
        phone: normalizeOptionalUserPhone(phone),
        role: 'user',
        active: true,
        isOnline: true,
        createdAt: nowIso,
        updatedAt: nowIso,
        lastLoginAt: nowIso,
        loginHistory: [nowIso],
        logoutHistory: [],
        deletedAt: null,
        settings: DEFAULT_SETTINGS,
      };
      await setDoc(userRef, omitRedundantUid(initialProfile as unknown as Record<string, unknown>));
      setUserProfile(initialProfile);
    }
  };

  const sendPasswordReset = async (email: string): Promise<void> => {
    const cleanEmail = email.trim().toLowerCase();
    const continueUrl =
      typeof window !== 'undefined'
        ? buildPasswordResetContinueUrl(window.location.origin, cleanEmail)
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
  };

  const verifyResetCode = async (oobCode: string): Promise<string> => {
    const verifiedEmail = await verifyPasswordResetCode(auth, oobCode.trim());
    return verifiedEmail.trim().toLowerCase();
  };

  const confirmPasswordResetWithCode = async (
    oobCode: string,
    newPassword: string
  ): Promise<string> => {
    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      throw new Error(strength.error || 'Please choose a stronger password.');
    }
    const verifiedEmail = await verifyResetCode(oobCode);
    await confirmPasswordReset(auth, oobCode.trim(), newPassword);
    await signInWithEmailAndPassword(auth, verifiedEmail, newPassword);
    return verifiedEmail;
  };

  const logout = async () => {
    const activeAuthUser = auth.currentUser;
    if (activeAuthUser) {
      try {
        sessionStorage.removeItem(`${ADMIN_SESSION_STORAGE_PREFIX}${activeAuthUser.uid}`);
      } catch {
        // ignore
      }
      // Persist offline/logout timestamp and immutable ADMIN_LOGOUT log BEFORE revoking auth token
      // Note: recordAdminSessionLogout only runs for explicit admins/{uid} members, never for employee_staff.
      const logoutTasks: Promise<unknown>[] = [
        recordUserSessionLogout(activeAuthUser.uid, userProfile?.logoutHistory),
      ];
      if (adminMember && adminMember.active) {
        logoutTasks.push(recordAdminSessionLogout(adminMember, activeAuthUser));
      }
      const syncPromise = Promise.allSettled(logoutTasks);
      const timeoutPromise = new Promise<void>((resolve) => setTimeout(resolve, 2500));
      await Promise.race([syncPromise, timeoutPromise]);
    }
    await fbSignOut(auth);
    clearCachedSessionHistory();
    setUser(null);
    setUserProfile(null);
    setAdminMember(null);
    setEmployeeProfile(null);
    setBootstrapNeeded(false);
  };

  const updateUserSettings = async (newSettings: Partial<UserSettings>) => {
    if (!user) return;
    const merged = { ...(userProfile?.settings || DEFAULT_SETTINGS), ...newSettings };
    const nowIso = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        settings: merged,
        updatedAt: nowIso,
      });
      setUserProfile((prev) => (prev ? { ...prev, settings: merged, updatedAt: nowIso } : prev));
    } catch (err) {
      console.warn('Could not save user settings to Firestore:', err);
      setUserProfile((prev) => (prev ? { ...prev, settings: merged } : prev));
    }
  };

  const updateUserProfile = async (newProfile: Partial<UserProfile>) => {
    if (!user) return;
    const nowIso = new Date().toISOString();
    // Explicitly allowlist editable profile fields (never role, active, deletedAt, uid, email)
    const safePatch: Record<string, unknown> = { updatedAt: nowIso };
    if (typeof newProfile.displayName === 'string') safePatch.displayName = newProfile.displayName;
    if (typeof newProfile.phone === 'string') {
      safePatch.phone = normalizeOptionalUserPhone(newProfile.phone);
    }
    if (typeof newProfile.organization === 'string') safePatch.organization = newProfile.organization;
    if (typeof newProfile.designation === 'string') safePatch.designation = newProfile.designation;
    if (typeof newProfile.photoURL === 'string') safePatch.photoURL = newProfile.photoURL;

    try {
      await updateDoc(doc(db, 'users', user.uid), safePatch);
      setUserProfile((prev) => (prev ? { ...prev, ...safePatch } : prev));
    } catch (err) {
      console.warn('Could not save user profile to Firestore:', err);
      setUserProfile((prev) => (prev ? { ...prev, ...safePatch } : prev));
    }
  };

  const { isAdmin, adminRole, isEmployee } = resolveEffectiveAuthRole({
    adminMember,
    employeeProfile,
  });

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        adminMember,
        adminRole,
        employeeProfile,
        loading,
        isAdmin,
        isEmployee,
        bootstrapNeeded,
        accountDisabled,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendPasswordReset,
        verifyResetCode,
        confirmPasswordResetWithCode,
        logout,
        updateUserSettings,
        updateUserProfile,
        refreshAdminState,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
