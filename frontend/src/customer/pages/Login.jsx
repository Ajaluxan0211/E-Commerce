import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import { EMAIL_REGEX, sanitizeCustomerRedirect } from '../../shared/utils/passwordStrength';

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    login,
    isAuthenticated,
    loadingAuth,
    sessionExpiredNotice,
    clearSessionExpiredNotice,
    notify,
  } = useStore();

  const [form, setForm] = useState({ email: '', password: '' });
  const [rememberMe, setRememberMe] = useState(true);
  const [showPass, setShowPass] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const redirectTo = sanitizeCustomerRedirect(location.state?.from, '/');
  const authRequired = Boolean(location.state?.authRequired);
  const resetSuccess = Boolean(location.state?.resetSuccess);

  useEffect(() => {
    if (!loadingAuth && isAuthenticated) {
      navigate(redirectTo, { replace: true });
    }
  }, [loadingAuth, isAuthenticated, navigate, redirectTo]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errorMsg) setErrorMsg('');
    if (sessionExpiredNotice) clearSessionExpiredNotice();
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const validateForm = () => {
    const errors = {};
    if (!EMAIL_REGEX.test(form.email.trim())) {
      errors.email = 'Please enter a valid email address.';
    }
    if (!form.password) {
      errors.password = 'Please enter your password.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!validateForm()) return;

    setLoading(true);
    try {
      const loggedIn = await login({
        email: form.email.trim(),
        password: form.password,
        rememberMe,
      });
      notify(`Welcome back, ${loggedIn.name}!`);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const msg = err.message || 'Invalid email or password';
      setErrorMsg(msg);
      notify(msg, 'info');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] pt-28 pb-16 flex items-center justify-center px-4">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md glass-card rounded-3xl p-7 sm:p-9 space-y-6 border border-white/15"
      >
        <div className="text-center space-y-1.5">
          <span className="font-display text-2xl font-bold tracking-wider text-white">AUREXA</span>
          <h1 className="text-xl sm:text-2xl font-bold text-white pt-1">Sign In to Your Account</h1>
          <p className="text-xs text-slate-400">
            Access your synchronized cart, saved wishlist, and live order deliveries.
          </p>
        </div>

        {/* Context Notices */}
        {resetSuccess && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-400/35 text-xs text-emerald-200 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#b4f02e] shrink-0 mt-0.5" />
            <span>Your password was reset successfully. Sign in below with your new password.</span>
          </div>
        )}

        {sessionExpiredNotice && (
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-400/35 text-xs text-amber-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{sessionExpiredNotice}</span>
          </div>
        )}

        {authRequired && !sessionExpiredNotice && (
          <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-400/30 text-xs text-sky-200 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <span>
              Please sign in or create an account to continue. Any items in your guest cart will be
              merged into your account automatically.
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Demo Quick Fill */}
        <div className="p-3 rounded-2xl bg-sky-500/10 border border-sky-400/25 flex items-center justify-between gap-3 text-xs">
          <div>
            <p className="font-bold text-sky-300">Demo Customer Account</p>
            <p className="font-mono text-slate-300">demo@aurexa.com • Customer@123</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setForm({ email: 'demo@aurexa.com', password: 'Customer@123' });
              setFieldErrors({});
              setErrorMsg('');
            }}
            className="px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-bold shrink-0 cursor-pointer"
          >
            Auto-Fill
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="name@example.com"
                value={form.email}
                onChange={(e) => updateField('email', e.target.value)}
                className={`w-full bg-[#0e182c] border rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                  fieldErrors.email
                    ? 'border-rose-400 focus:border-rose-400'
                    : 'border-white/10 focus:border-sky-500'
                }`}
              />
            </div>
            {fieldErrors.email && <p className="text-xs text-rose-400 mt-1">{fieldErrors.email}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-300">Password</label>
              <Link
                to="/forgot-password"
                className="text-xs font-semibold text-sky-400 hover:text-sky-300"
              >
                Forgot Password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPass ? 'text' : 'password'}
                required
                autoComplete="current-password"
                placeholder="Enter your password"
                value={form.password}
                onChange={(e) => updateField('password', e.target.value)}
                className={`w-full bg-[#0e182c] border rounded-xl pl-10 pr-11 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                  fieldErrors.password
                    ? 'border-rose-400 focus:border-rose-400'
                    : 'border-white/10 focus:border-sky-500'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPass((p) => !p)}
                aria-label={showPass ? 'Hide password' : 'Show password'}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {fieldErrors.password && (
              <p className="text-xs text-rose-400 mt-1">{fieldErrors.password}</p>
            )}
          </div>

          {/* Remember Session Option */}
          <label className="flex items-center justify-between gap-3 text-xs text-slate-300 cursor-pointer select-none pt-0.5">
            <span className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded accent-[#b4f02e] cursor-pointer"
              />
              <span>Remember session on this device</span>
            </span>
            <span className="text-[11px] text-slate-500">
              {rememberMe ? '7-day session' : 'Clears on close'}
            </span>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer shadow-[0_8px_24px_rgba(180,240,46,0.25)]"
          >
            <span>{loading ? 'Signing In...' : 'Sign In'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <p className="text-center text-xs text-slate-400">
          New to AUREXA?{' '}
          <Link
            to="/register"
            state={{ from: redirectTo }}
            className="font-bold text-[#b4f02e] hover:underline"
          >
            Create a Customer Account
          </Link>
        </p>
      </motion.div>
    </div>
  );
}
