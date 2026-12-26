import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  User,
  Mail,
  Lock,
  Phone,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Check,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import {
  EMAIL_REGEX,
  PHONE_CHARS_REGEX,
  evaluatePasswordStrength,
  sanitizeCustomerRedirect,
} from '../../shared/utils/passwordStrength';

export default function Register() {
  const navigate = useNavigate();
  const location = useLocation();
  const { register, isAuthenticated, loadingAuth, notify } = useStore();

  const redirectTo = sanitizeCustomerRedirect(location.state?.from, '/account');

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!loadingAuth && isAuthenticated && !successMsg) {
      navigate(redirectTo, { replace: true });
    }
  }, [loadingAuth, isAuthenticated, navigate, redirectTo, successMsg]);

  const strength = evaluatePasswordStrength(form.password);
  const passwordsMatch =
    form.confirmPassword.length > 0 && form.password === form.confirmPassword;

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (serverError) setServerError('');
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
    const name = form.name.trim();
    const email = form.email.trim();
    const phone = form.phone.trim();
    const phoneDigits = phone.replace(/\D/g, '');

    if (name.length < 2) {
      errors.name = 'Full name must be at least 2 characters.';
    }
    if (!EMAIL_REGEX.test(email)) {
      errors.email = 'Enter a valid email address (e.g. alex@example.com).';
    }
    if (!PHONE_CHARS_REGEX.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
      errors.phone = 'Enter a valid phone number (7–15 digits).';
    }
    if (!strength.isValidMinimum) {
      errors.password =
        'Password must be at least 8 characters and include both letters and numbers.';
    }
    if (!form.confirmPassword) {
      errors.confirmPassword = 'Please confirm your password.';
    } else if (form.password !== form.confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    if (!validateForm()) return;

    setLoading(true);
    try {
      const created = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
      });
      setSuccessMsg(`Account created! Welcome to AUREXA, ${created.name}.`);
      notify(`Welcome to AUREXA, ${created.name}!`);
      setTimeout(() => {
        navigate(redirectTo, { replace: true });
      }, 600);
    } catch (err) {
      const msg = err.message || 'Registration failed. Please check your details.';
      setServerError(msg);
      if (err.status === 409 || msg.toLowerCase().includes('email')) {
        setFieldErrors((prev) => ({ ...prev, email: msg }));
      }
      notify(msg, 'info');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[88vh] pt-28 pb-16 flex items-center justify-center px-4">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-lg glass-card rounded-3xl p-7 sm:p-9 space-y-6 border border-white/15"
      >
        <div className="text-center space-y-1.5">
          <span className="font-display text-2xl font-bold tracking-wider text-white">AUREXA</span>
          <h1 className="text-xl sm:text-2xl font-bold text-white pt-1">
            Create Your Customer Account
          </h1>
          <p className="text-xs text-slate-400">
            Sync your shopping cart across devices, unlock member coupons, and track live orders.
          </p>
        </div>

        {serverError && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{serverError}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-400/35 text-xs text-emerald-200 flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#b4f02e] shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Full Name */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Full Name <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                autoComplete="name"
                placeholder="Elena Vance"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                className={`w-full bg-[#0e182c] border rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                  fieldErrors.name
                    ? 'border-rose-400 focus:border-rose-400'
                    : 'border-white/10 focus:border-sky-500'
                }`}
              />
            </div>
            {fieldErrors.name && <p className="text-xs text-rose-400 mt-1">{fieldErrors.name}</p>}
          </div>

          {/* Email Address */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Email Address <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="elena@example.com"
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

          {/* Phone Number */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Phone Number <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                required
                autoComplete="tel"
                placeholder="+1 (555) 234-8910"
                value={form.phone}
                onChange={(e) => updateField('phone', e.target.value)}
                className={`w-full bg-[#0e182c] border rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                  fieldErrors.phone
                    ? 'border-rose-400 focus:border-rose-400'
                    : 'border-white/10 focus:border-sky-500'
                }`}
              />
            </div>
            {fieldErrors.phone && <p className="text-xs text-rose-400 mt-1">{fieldErrors.phone}</p>}
          </div>

          {/* Password + Strength Meter */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Password <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPass ? 'text' : 'password'}
                required
                autoComplete="new-password"
                placeholder="At least 8 characters with letters & numbers"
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

            {/* Password Strength Indicator */}
            <div className="mt-2.5 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Password strength</span>
                <span className={`font-bold ${strength.textClass}`}>{strength.label}</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((bar) => (
                  <div
                    key={bar}
                    className={`h-1.5 rounded-full transition-colors ${
                      strength.score >= bar ? strength.colorClass : 'bg-white/10'
                    }`}
                  />
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1 text-[11px] pt-0.5">
                <span
                  className={`inline-flex items-center gap-1 ${
                    strength.checks.minLength ? 'text-emerald-300' : 'text-slate-500'
                  }`}
                >
                  <Check className="w-3 h-3" /> 8+ characters
                </span>
                <span
                  className={`inline-flex items-center gap-1 ${
                    strength.checks.hasLetters && strength.checks.hasNumber
                      ? 'text-emerald-300'
                      : 'text-slate-500'
                  }`}
                >
                  <Check className="w-3 h-3" /> Letters & numbers
                </span>
                <span
                  className={`inline-flex items-center gap-1 ${
                    strength.checks.hasMixedCase ? 'text-emerald-300' : 'text-slate-500'
                  }`}
                >
                  <Check className="w-3 h-3" /> Upper & lowercase
                </span>
                <span
                  className={`inline-flex items-center gap-1 ${
                    strength.checks.hasSpecial ? 'text-emerald-300' : 'text-slate-500'
                  }`}
                >
                  <Check className="w-3 h-3" /> Special symbol
                </span>
              </div>
            </div>
          </div>

          {/* Confirm Password */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Confirm Password <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showConfirmPass ? 'text' : 'password'}
                required
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={form.confirmPassword}
                onChange={(e) => updateField('confirmPassword', e.target.value)}
                className={`w-full bg-[#0e182c] border rounded-xl pl-10 pr-11 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                  fieldErrors.confirmPassword
                    ? 'border-rose-400 focus:border-rose-400'
                    : passwordsMatch
                      ? 'border-emerald-400/60 focus:border-emerald-400'
                      : 'border-white/10 focus:border-sky-500'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPass((p) => !p)}
                aria-label={showConfirmPass ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {fieldErrors.confirmPassword ? (
              <p className="text-xs text-rose-400 mt-1">{fieldErrors.confirmPassword}</p>
            ) : (
              passwordsMatch && (
                <p className="text-xs text-emerald-300 mt-1 inline-flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> Passwords match
                </p>
              )
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer shadow-[0_8px_24px_rgba(180,240,46,0.25)]"
          >
            <span>{loading ? 'Creating Account...' : 'Create Customer Account'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <p className="text-center text-xs text-slate-400">
          Already have an account?{' '}
          <Link
            to="/login"
            state={{ from: redirectTo }}
            className="font-bold text-sky-400 hover:underline"
          >
            Sign In
          </Link>
        </p>
      </motion.div>
    </div>
  );
}
