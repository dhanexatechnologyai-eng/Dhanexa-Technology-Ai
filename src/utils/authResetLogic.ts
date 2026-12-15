import { isValidEmail } from './leadValidation.ts';

export interface PortalResetUrlParams {
  oobCode: string | null;
  resetVerified: boolean;
  email: string;
}

export interface ResetEmailValidationResult {
  valid: boolean;
  normalizedEmail: string;
  error: string | null;
}

export interface NewPasswordValidationResult {
  valid: boolean;
  error: string | null;
}

/**
 * Extracts Firebase password reset parameters from window.location.search:
 * - Direct Firebase action link: ?mode=resetPassword&oobCode=...
 * - Post-reset continueUrl redirect: ?resetVerified=1&email=...
 */
export function parsePortalResetUrlParams(search: string): PortalResetUrlParams {
  const params = new URLSearchParams(search || '');
  const mode = (params.get('mode') || '').trim();
  const oobCode =
    mode === 'resetPassword' ? (params.get('oobCode') || '').trim() || null : null;
  const resetVerified = params.get('resetVerified') === '1';
  const email = (params.get('email') || '').trim().toLowerCase();

  return { oobCode, resetVerified, email };
}

/**
 * Builds the continue URL passed to Firebase Auth's sendPasswordResetEmail
 * so users return directly to the portal with their email pre-filled.
 */
export function buildPasswordResetContinueUrl(
  origin: string | undefined,
  email: string
): string | undefined {
  const cleanOrigin = (origin || '').trim().replace(/\/+$/, '');
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanOrigin || !cleanEmail) return undefined;
  return `${cleanOrigin}/?resetVerified=1&email=${encodeURIComponent(cleanEmail)}`;
}

export function validateResetEmailInput(email: string): ResetEmailValidationResult {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) {
    return {
      valid: false,
      normalizedEmail: '',
      error: 'Please enter the email address associated with your account.',
    };
  }
  if (!isValidEmail(normalizedEmail)) {
    return {
      valid: false,
      normalizedEmail,
      error: 'Please enter a valid email address (for example, name@organization.com).',
    };
  }
  return { valid: true, normalizedEmail, error: null };
}

export function validatePasswordStrength(password: string): NewPasswordValidationResult {
  if (!password || password.length < 8) {
    return {
      valid: false,
      error: 'Password must be at least 8 characters long.',
    };
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      valid: false,
      error: 'Password must include uppercase letters, lowercase letters, and at least one number.',
    };
  }
  return { valid: true, error: null };
}

export function validateNewPasswordPair(
  password: string,
  confirmPassword: string
): NewPasswordValidationResult {
  const strength = validatePasswordStrength(password);
  if (!strength.valid) {
    return strength;
  }
  if (password !== confirmPassword) {
    return {
      valid: false,
      error: 'Passwords do not match. Please re-enter your new password.',
    };
  }
  return { valid: true, error: null };
}

function extractFirebaseAuthCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code?: unknown }).code || '').trim();
  }
  if (error instanceof Error) {
    const match = error.message.match(/auth\/[a-z0-9-]+/i);
    if (match) return match[0].toLowerCase();
  }
  return '';
}

export interface FirebaseConfigValidationResult {
  valid: boolean;
  missingKeys: string[];
}

export function validateFirebaseConfig(
  config: Record<string, unknown> | null | undefined
): FirebaseConfigValidationResult {
  const requiredKeys = ['apiKey', 'authDomain', 'projectId', 'appId', 'firestoreDatabaseId'];
  if (!config || typeof config !== 'object') {
    return { valid: false, missingKeys: requiredKeys };
  }
  const missingKeys = requiredKeys.filter((key) => {
    const value = config[key];
    return typeof value !== 'string' || !value.trim();
  });
  return { valid: missingKeys.length === 0, missingKeys };
}

export interface GoogleSignInErrorClassification {
  code: string;
  isUserCancellation: boolean;
  isConfigurationError: boolean;
  message: string;
}

export function classifyGoogleSignInError(
  error: unknown,
  currentHostname?: string,
  projectId?: string
): GoogleSignInErrorClassification {
  const code = extractFirebaseAuthCode(error);
  const isUserCancellation =
    code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request';
  const isConfigurationError =
    code === 'auth/unauthorized-domain' ||
    code === 'auth/operation-not-allowed' ||
    code === 'auth/invalid-api-key' ||
    code === 'auth/app-not-authorized';

  return {
    code,
    isUserCancellation,
    isConfigurationError,
    message: formatFirebaseAuthError(
      error,
      'Google sign-in could not be completed. Please try again.',
      currentHostname,
      projectId
    ),
  };
}

export function formatFirebaseAuthError(
  error: unknown,
  fallback = 'Authentication failed. Please try again.',
  currentHostname?: string,
  projectId?: string
): string {
  const code = extractFirebaseAuthCode(error);

  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Use "Forgot password?" to reset access.';
    case 'auth/email-already-in-use':
      return 'Unable to complete registration with this email address. Please sign in or use "Forgot password?" to recover access.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method. Please sign in with your email and password below.';
    case 'auth/weak-password':
      return 'Password is too weak. Please choose at least 8 characters including uppercase, lowercase, and a number.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes before trying again.';
    case 'auth/network-request-failed':
      return 'Network error while reaching Firebase Authentication. Please check your internet connection.';
    case 'auth/expired-action-code':
      return 'This password reset link has expired. Please request a new reset link below.';
    case 'auth/invalid-action-code':
      return 'This password reset link is invalid or has already been used. Please request a fresh link.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing sign-in.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in popup was already open. Please try signing in again.';
    case 'auth/popup-blocked':
      return 'Google sign-in popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/unauthorized-domain': {
      const host =
        (currentHostname || '').trim() ||
        (typeof window !== 'undefined' ? window.location.hostname : '');
      const projectSuffix = projectId ? ` (project: ${projectId})` : '';
      return host
        ? `Google sign-in is not yet authorized for "${host}". Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains${projectSuffix}, or sign in with Email & Password below.`
        : `Google sign-in is not authorized for this domain. Add your site domain in Firebase Console → Authentication → Settings → Authorized domains${projectSuffix}.`;
    }
    case 'auth/operation-not-allowed':
      return 'Google sign-in is currently disabled in Firebase Authentication. Enable Google under Firebase Console → Authentication → Sign-in method.';
    case 'auth/invalid-api-key':
    case 'auth/app-not-authorized':
      return 'Firebase Authentication configuration mismatch. Please verify firebase-applet-config.json matches your Firebase project.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact Dhanexa support.';
    default: {
      if (error instanceof Error && error.message.trim()) {
        return error.message.replace(/^Firebase:\s*/i, '').trim();
      }
      return fallback;
    }
  }
}
