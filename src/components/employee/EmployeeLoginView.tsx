import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import {
  completeVerifiedPasswordResetAndActivate,
  sendEmployeePasswordReset,
  toFriendlyHrError,
  verifyEmployeePasswordResetCode,
} from '../../lib/hrService.ts';
import { parseEmployeeResetUrlParams } from '../../utils/hrLogic.ts';
import { isValidEmail } from '../../utils/leadValidation.ts';
import { validatePasswordStrength } from '../../utils/authResetLogic.ts';
import { toSafeMediaUrl } from '../../utils/securityUtils.ts';

interface EmployeeLoginViewProps {
  logoUrl: string;
  siteName: string;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onBackToSite: () => void;
}

export const EmployeeLoginView: React.FC<EmployeeLoginViewProps> = ({
  logoUrl,
  siteName,
  theme,
  onToggleTheme,
  onBackToSite,
}) => {
  const { signInWithEmail } = useAuth();
  const [mode, setMode] = useState<'login' | 'forgot' | 'confirm_reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [oobCode, setOobCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  // Detect verified password reset redirects (?resetVerified=1&email=...) or Firebase OOB codes (?mode=resetPassword&oobCode=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = parseEmployeeResetUrlParams(window.location.search);

    if (params.oobCode) {
      setMode('confirm_reset');
      setOobCode(params.oobCode);
      setVerifyingCode(true);
      setError(null);
      setResetSuccess(null);

      verifyEmployeePasswordResetCode(params.oobCode)
        .then((verifiedEmail) => {
          setEmail(verifiedEmail);
          setResetSuccess(
            `Password reset link verified for ${verifiedEmail}. Set your new password below to automatically activate and open your Employee Portal.`
          );
        })
        .catch((err) => {
          setError(
            toFriendlyHrError(
              err,
              'This password reset link is invalid or has expired. Please request a fresh link below.'
            )
          );
          setOobCode(null);
          setMode('forgot');
        })
        .finally(() => {
          setVerifyingCode(false);
        });
      return;
    }

    if (params.resetVerified) {
      if (params.email) {
        setEmail(params.email);
      }
      setResetSuccess(
        params.email
          ? `Password reset verified for ${params.email}. Sign in with your new password below — if your employee account is pending activation, it will activate automatically.`
          : 'Your password reset is verified. Sign in with your new password below to activate and open your Employee Portal.'
      );
    }
  }, []);

  const clearResetQueryParams = () => {
    if (typeof window === 'undefined') return;
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!isValidEmail(trimmedEmail)) {
      setError('Please enter your work email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setBusy(true);
    try {
      await signInWithEmail(trimmedEmail, password);
      clearResetQueryParams();
    } catch (err) {
      setError(toFriendlyHrError(err, 'Unable to sign in right now. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmResetAndActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!oobCode) {
      setError('Reset code is missing or expired. Please request a new password reset link.');
      setMode('forgot');
      return;
    }
    const passCheck = validatePasswordStrength(password);
    if (!passCheck.valid) {
      setError(
        passCheck.error ||
          'Password must be at least 8 characters with uppercase, lowercase, and a number.'
      );
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter your new password.');
      return;
    }

    setBusy(true);
    try {
      await completeVerifiedPasswordResetAndActivate(oobCode, password);
      clearResetQueryParams();
    } catch (err) {
      setError(
        toFriendlyHrError(
          err,
          'Could not complete password reset. Request a fresh link and try again.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetSuccess(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!isValidEmail(trimmedEmail)) {
      setError('Please enter a valid work email address.');
      return;
    }

    setBusy(true);
    try {
      await sendEmployeePasswordReset(trimmedEmail);
      setResetSuccess(
        `If an employee account exists for ${trimmedEmail}, we have sent a password reset link. After resetting your password, you will return here to activate and open your Employee Portal.`
      );
    } catch (err) {
      setError(
        toFriendlyHrError(err, 'Could not send a password reset email right now. Please try again.')
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="employee-login-page"
      className="min-h-screen bg-slate-950 text-slate-100 flex flex-col"
    >
      {/* Top Bar */}
      <header className="w-full px-4 sm:px-6 h-16 flex items-center justify-between border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <button
          type="button"
          onClick={onBackToSite}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 hover:text-white px-3 py-2 rounded-xl hover:bg-slate-900 border border-transparent hover:border-slate-800 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-blue-400" />
          <span>Back to Website</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="w-9 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-blue-500" />
          )}
        </button>
      </header>

      {/* Main Auth Card */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-slate-950 border border-slate-800 p-1.5 flex items-center justify-center shadow-sm overflow-hidden">
              <img
                src={toSafeMediaUrl(logoUrl) || '/assets/logo.png'}
                alt={siteName}
                className="w-full h-full object-contain rounded-xl"
              />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-white">
                Employee Portal
              </h1>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                {mode === 'login'
                  ? 'Sign in with your work email to mark attendance and manage leave.'
                  : mode === 'confirm_reset'
                  ? 'Set your new password to verify your reset and activate your employee profile.'
                  : 'Enter your work email and we will send you a link to set a new password.'}
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-950/50 border border-rose-500/40 px-4 py-3 text-xs text-rose-200 leading-relaxed"
            >
              {error}
            </div>
          )}

          {resetSuccess && (
            <div
              role="status"
              data-testid="employee-reset-verified-banner"
              className="rounded-xl bg-emerald-950/50 border border-emerald-500/40 px-4 py-3 text-xs text-emerald-200 flex items-start gap-2.5 leading-relaxed"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{resetSuccess}</span>
            </div>
          )}

          {mode === 'confirm_reset' ? (
            verifyingCode ? (
              <div className="py-8 flex flex-col items-center justify-center gap-3 text-xs text-slate-300">
                <RefreshCw className="w-5 h-5 animate-spin text-blue-400" />
                <span>Verifying password reset link...</span>
              </div>
            ) : (
              <form onSubmit={handleConfirmResetAndActivate} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="emp-confirm-email"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Verified Work Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="emp-confirm-email"
                      type="email"
                      value={email}
                      readOnly
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-950/70 border border-slate-800 text-sm text-slate-300"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="emp-new-password"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="emp-new-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 8 chars (A-Z, a-z, 0-9)"
                      className="w-full pl-10 pr-11 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="emp-confirm-password"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="emp-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500"
                    />
                  </div>
                </div>

                <motion.button
                  whileTap={{ scale: 0.99 }}
                  type="submit"
                  disabled={busy}
                  className="w-full py-3.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-bold text-sm shadow-lg shadow-blue-950/30 transition-colors cursor-pointer"
                >
                  {busy ? 'Activating Employee Account...' : 'Save Password & Activate Portal'}
                </motion.button>

                <button
                  type="button"
                  onClick={() => {
                    clearResetQueryParams();
                    setOobCode(null);
                    setMode('login');
                    setError(null);
                    setResetSuccess(null);
                  }}
                  className="w-full py-2.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  Back to Sign In
                </button>
              </form>
            )
          ) : mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="emp-login-email"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Work Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="emp-login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@dhanexatechnologies.site"
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="emp-login-password"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError(null);
                      setResetSuccess(null);
                    }}
                    className="text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="emp-login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-10 pr-11 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <motion.button
                whileTap={{ scale: 0.99 }}
                type="submit"
                disabled={busy}
                className="w-full py-3.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-bold text-sm shadow-lg shadow-blue-950/30 transition-colors cursor-pointer"
              >
                {busy ? 'Signing in...' : 'Sign In'}
              </motion.button>
            </form>
          ) : (
            <form onSubmit={handlePasswordReset} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="emp-reset-email"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Work Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="emp-reset-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@dhanexatechnologies.site"
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500"
                  />
                </div>
              </div>

              <motion.button
                whileTap={{ scale: 0.99 }}
                type="submit"
                disabled={busy}
                className="w-full py-3.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>{busy ? 'Sending link...' : 'Send Password Reset Link'}</span>
              </motion.button>

              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setResetSuccess(null);
                }}
                className="w-full py-2.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                Back to Sign In
              </button>
            </form>
          )}

          <p className="text-[11px] text-slate-400 text-center pt-3 border-t border-slate-800/80 leading-relaxed">
            Employee accounts are created by HR. Need access or help signing in? Contact your HR team.
          </p>
        </motion.div>
      </main>
    </div>
  );
};
