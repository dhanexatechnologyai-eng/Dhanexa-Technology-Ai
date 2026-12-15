import React, { useEffect, useState } from 'react';
import {
  X,
  Mail,
  Lock,
  User,
  Building,
  Phone,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Eye,
  EyeOff,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { firebaseProjectId } from '../lib/firebase.ts';
import { cleanPhoneNumber, isValidPhone, sanitizePhoneInput } from '../utils/leadValidation.ts';
import {
  formatFirebaseAuthError,
  validateNewPasswordPair,
  validatePasswordStrength,
  validateResetEmailInput,
} from '../utils/authResetLogic.ts';

type AuthModalMode = 'login' | 'register' | 'forgot' | 'confirm_reset';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultMode?: 'login' | 'register';
  initialEmail?: string;
  initialResetCode?: string | null;
  initialResetVerified?: boolean;
  onClearResetParams?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  defaultMode = 'login',
  initialEmail = '',
  initialResetCode = null,
  initialResetVerified = false,
  onClearResetParams,
}) => {
  const {
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    verifyResetCode,
    confirmPasswordResetWithCode,
  } = useAuth();

  const [mode, setMode] = useState<AuthModalMode>(defaultMode);
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [organization, setOrganization] = useState('');
  const [phone, setPhone] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [resetSentEmail, setResetSentEmail] = useState<string | null>(null);
  const [activeOobCode, setActiveOobCode] = useState<string | null>(null);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync modal state whenever it opens or receives a password reset redirect
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setPassword('');
    setConfirmPassword('');
    setResetSentEmail(null);

    if (initialEmail) {
      setEmail(initialEmail);
    }

    if (initialResetCode) {
      setMode('confirm_reset');
      setActiveOobCode(initialResetCode);
      setVerifyingCode(true);
      setStatusMsg('');

      let cancelled = false;
      verifyResetCode(initialResetCode)
        .then((verifiedEmail) => {
          if (cancelled) return;
          setEmail(verifiedEmail);
          setStatusMsg(
            `Password reset link verified for ${verifiedEmail}. Choose a new password below.`
          );
        })
        .catch((err) => {
          if (cancelled) return;
          setErrorMsg(
            formatFirebaseAuthError(
              err,
              'This password reset link is invalid or has expired. Request a new link below.'
            )
          );
          setActiveOobCode(null);
          setMode('forgot');
        })
        .finally(() => {
          if (!cancelled) setVerifyingCode(false);
        });

      return () => {
        cancelled = true;
      };
    }

    setActiveOobCode(null);
    setMode(defaultMode);
    if (initialResetVerified) {
      setStatusMsg(
        initialEmail
          ? `Your password for ${initialEmail} has been updated. Sign in with your new password below.`
          : 'Your password has been updated. Sign in with your new password below.'
      );
    } else {
      setStatusMsg('');
    }
  }, [isOpen, defaultMode, initialEmail, initialResetCode, initialResetVerified, verifyResetCode]);

  if (!isOpen) return null;

  const handleClose = () => {
    if (initialResetCode || initialResetVerified) {
      onClearResetParams?.();
    }
    onClose();
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setIsSubmitting(true);
    try {
      await signInWithGoogle();
      onClearResetParams?.();
      onClose();
    } catch (err: unknown) {
      const host = typeof window !== 'undefined' ? window.location.hostname : undefined;
      setErrorMsg(
        formatFirebaseAuthError(
          err,
          'Google sign-in was cancelled or failed.',
          host,
          firebaseProjectId
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    setIsSubmitting(true);

    try {
      if (mode === 'login') {
        await signInWithEmail(email.trim().toLowerCase(), password);
        onClearResetParams?.();
        onClose();
      } else if (mode === 'register') {
        if (!displayName.trim()) {
          throw new Error('Please enter your full name.');
        }
        if (phone.trim() && !isValidPhone(phone)) {
          throw new Error('Please enter a valid 10-digit mobile number or leave it blank.');
        }
        const passStrength = validatePasswordStrength(password);
        if (!passStrength.valid) {
          throw new Error(passStrength.error || 'Please choose a stronger password.');
        }
        await registerWithEmail(
          displayName.trim(),
          email.trim().toLowerCase(),
          password,
          organization.trim(),
          phone.trim() ? cleanPhoneNumber(phone) : ''
        );
        onClearResetParams?.();
        onClose();
      } else if (mode === 'forgot') {
        const emailCheck = validateResetEmailInput(email);
        if (!emailCheck.valid) {
          setErrorMsg(emailCheck.error || 'Please enter a valid email address.');
          return;
        }
        await sendPasswordReset(emailCheck.normalizedEmail);
        setEmail(emailCheck.normalizedEmail);
        setResetSentEmail(emailCheck.normalizedEmail);
        setStatusMsg(
          `Password reset link sent to ${emailCheck.normalizedEmail}. Check your inbox (and Spam/Junk folder) to set a new password.`
        );
      } else if (mode === 'confirm_reset') {
        if (!activeOobCode) {
          setErrorMsg('Reset link expired or missing. Please request a fresh password reset link.');
          setMode('forgot');
          return;
        }
        const passCheck = validateNewPasswordPair(password, confirmPassword);
        if (!passCheck.valid) {
          setErrorMsg(passCheck.error || 'Please check your new password.');
          return;
        }
        await confirmPasswordResetWithCode(activeOobCode, password);
        onClearResetParams?.();
        onClose();
      }
    } catch (err: unknown) {
      setErrorMsg(
        formatFirebaseAuthError(
          err,
          mode === 'forgot'
            ? 'Could not send password reset email right now. Please try again.'
            : 'Authentication failed. Please verify your credentials.'
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const titleText =
    mode === 'login'
      ? 'Sign In to Your Account'
      : mode === 'register'
      ? 'Create an Account'
      : mode === 'forgot'
      ? 'Reset Your Password'
      : 'Set a New Password';

  const subtitleText =
    mode === 'login'
      ? 'Access your saved consultation history, enquiry details, and portal settings.'
      : mode === 'register'
      ? 'Register to track college ERP proposals, live demos, and AI solutions.'
      : mode === 'forgot'
      ? 'Enter your registered email address and we will send you a secure Firebase password reset link.'
      : 'Enter and confirm a strong new password for your Dhanexa account.';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-5 sm:p-8 overflow-hidden text-slate-100 max-h-[90dvh] overflow-y-auto overscroll-contain"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
      >
        {/* Ambient Top Glow */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 via-indigo-500 to-emerald-400" />

        {/* Close Button */}
        <button
          type="button"
          onClick={handleClose}
          className="absolute top-3.5 right-3.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label="Close authentication modal"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="text-left mb-6 pr-12">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Secure Dhanexa Portal</span>
          </div>
          <h2 id="auth-modal-title" className="text-2xl font-black text-white tracking-tight">
            {titleText}
          </h2>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed">{subtitleText}</p>
        </div>

        {/* Mode Toggle Tabs (only in login/register views) */}
        {(mode === 'login' || mode === 'register') && (
          <div className="flex p-1 rounded-xl bg-slate-950 border border-slate-800 mb-6 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
                setStatusMsg('');
              }}
              className={`flex-1 py-2 rounded-lg transition-all cursor-pointer ${
                mode === 'login'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg('');
                setStatusMsg('');
              }}
              className={`flex-1 py-2 rounded-lg transition-all cursor-pointer ${
                mode === 'register'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Register / Sign Up
            </button>
          </div>
        )}

        {/* Error Notice */}
        {errorMsg && (
          <div
            role="alert"
            data-testid="auth-error-banner"
            className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-start gap-2.5 leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
            <div className="flex-1">{errorMsg}</div>
          </div>
        )}

        {/* Success / Status Notice */}
        {statusMsg && (
          <div
            role="status"
            data-testid="auth-reset-sent-banner"
            className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-start gap-2.5 leading-relaxed"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
            <div className="flex-1">{statusMsg}</div>
          </div>
        )}

        {/* Google One-Click Sign-In (login & register only) */}
        {(mode === 'login' || mode === 'register') && (
          <>
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isSubmitting}
              className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs sm:text-sm flex items-center justify-center gap-3 transition-all shadow-md active:scale-[0.99] disabled:opacity-50 cursor-pointer mb-5"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                />
              </svg>
              <span>Continue with Google (Gmail)</span>
            </button>

            {/* Centered Divider */}
            <div className="flex items-center gap-3 mb-5">
              <div className="flex-1 border-t border-slate-800" />
              <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold whitespace-nowrap">
                Or with email
              </span>
              <div className="flex-1 border-t border-slate-800" />
            </div>
          </>
        )}

        {/* Forms */}
        {mode === 'confirm_reset' && verifyingCode ? (
          <div className="py-8 flex flex-col items-center justify-center gap-3 text-xs text-slate-300">
            <RefreshCw className="w-5 h-5 animate-spin text-emerald-400" />
            <span>Verifying password reset link...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate={mode === 'forgot'}>
            {mode === 'register' && (
              <>
                <div>
                  <label
                    htmlFor="auth-full-name"
                    className="block text-xs font-semibold text-slate-300 mb-1"
                  >
                    Full Name *
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-2.5 w-4 h-4 text-slate-500 pointer-events-none" />
                    <input
                      id="auth-full-name"
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Priya Mohanty"
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="auth-org"
                      className="block text-xs font-semibold text-slate-300 mb-1"
                    >
                      Organization / College
                    </label>
                    <div className="relative">
                      <Building className="absolute left-3 top-2.5 w-4 h-4 text-slate-500 pointer-events-none" />
                      <input
                        id="auth-org"
                        type="text"
                        value={organization}
                        onChange={(e) => setOrganization(e.target.value)}
                        placeholder="e.g. Utkal Tech"
                        className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-phone"
                      className="block text-xs font-semibold text-slate-300 mb-1"
                    >
                      Phone / WhatsApp
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-2.5 w-4 h-4 text-slate-500 pointer-events-none" />
                      <input
                        id="auth-phone"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={phone}
                        onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                        placeholder="10-digit number"
                        className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-slate-300 mb-1"
              >
                {mode === 'confirm_reset' ? 'Verified Email Address' : 'Email Address *'}
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 w-4 h-4 text-slate-500 pointer-events-none" />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  readOnly={mode === 'confirm_reset'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@organization.com"
                  className={`w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs focus:outline-none focus:border-emerald-500 ${
                    mode === 'confirm_reset' ? 'text-slate-400' : 'text-white placeholder-slate-500'
                  }`}
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    {mode === 'confirm_reset' ? 'New Password *' : 'Password *'}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      data-testid="auth-forgot-password-btn"
                      onClick={() => {
                        setMode('forgot');
                        setErrorMsg('');
                        setStatusMsg('');
                        setResetSentEmail(null);
                      }}
                      className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 w-4 h-4 text-slate-500 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={
                      mode === 'login' ? 'current-password' : 'new-password'
                    }
                    required
                    minLength={mode === 'login' ? 6 : 8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'login'
                        ? 'Enter your password'
                        : 'Min 8 chars (A-Z, a-z, 0-9)'
                    }
                    className="w-full pl-9 pr-10 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'confirm_reset' && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-semibold text-slate-300 mb-1"
                >
                  Confirm New Password *
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 w-4 h-4 text-slate-500 pointer-events-none" />
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              data-testid={mode === 'forgot' ? 'auth-send-reset-btn' : 'auth-submit-btn'}
              className="w-full mt-2 py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-emerald-500/20 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
            >
              {mode === 'forgot' ? (
                <>
                  <KeyRound className="w-4 h-4" />
                  <span>
                    {isSubmitting
                      ? 'Sending Reset Link...'
                      : resetSentEmail
                      ? 'Resend Reset Link'
                      : 'Send Reset Link'}
                  </span>
                </>
              ) : mode === 'confirm_reset' ? (
                <>
                  <KeyRound className="w-4 h-4" />
                  <span>{isSubmitting ? 'Updating Password...' : 'Save Password & Sign In'}</span>
                </>
              ) : (
                <>
                  <span>
                    {isSubmitting
                      ? mode === 'login'
                        ? 'Signing In...'
                        : 'Creating Account...'
                      : mode === 'login'
                      ? 'Sign In to Account'
                      : 'Register & Join'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            {(mode === 'forgot' || mode === 'confirm_reset') && (
              <button
                type="button"
                data-testid="auth-back-to-login-btn"
                onClick={() => {
                  if (mode === 'confirm_reset') {
                    onClearResetParams?.();
                  }
                  setActiveOobCode(null);
                  setMode('login');
                  setErrorMsg('');
                  setStatusMsg('');
                  setResetSentEmail(null);
                }}
                className="w-full py-2.5 text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign In</span>
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
