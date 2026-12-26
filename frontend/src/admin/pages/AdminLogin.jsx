import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ShieldCheck,
  Lock,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  Terminal,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';

function resolveSafeAdminRedirect(from) {
  if (
    typeof from === 'string' &&
    from.startsWith('/admin') &&
    !from.startsWith('//') &&
    from !== '/admin/login'
  ) {
    return from;
  }
  return '/admin';
}

export default function AdminLogin() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAdmin, adminLogin, notify } = useStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const targetRoute = resolveSafeAdminRedirect(location.state?.from);

  useEffect(() => {
    if (isAdmin) {
      navigate(targetRoute, { replace: true });
    }
  }, [isAdmin, navigate, targetRoute]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      await adminLogin({ email: email.trim(), password });
      notify('Authenticated — Welcome to Aurexa Admin Dashboard');
      navigate(targetRoute, { replace: true });
    } catch (err) {
      const msg = err.message || 'Invalid administrator credentials';
      setErrorMsg(msg);
      notify(msg, 'info');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#030813] flex flex-col items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md glass-card rounded-3xl p-7 sm:p-9 space-y-6 border border-white/15"
      >
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Storefront
          </Link>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase px-2.5 py-1 rounded-full bg-[#b4f02e]/15 text-[#b4f02e] border border-[#b4f02e]/30">
            <ShieldCheck className="w-3.5 h-3.5" /> Authorized Access
          </span>
        </div>

        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-white">AUREXA Admin Portal</h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Sign in with your verified owner or administrator credentials to manage store
            operations, inventory, and orders.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300">
              Administrator Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="owner@yourdomain.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                className="w-full bg-[#0c1629] border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#b4f02e]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                placeholder="Enter administrator password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                className="w-full bg-[#0c1629] border border-white/10 rounded-xl pl-10 pr-11 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#b4f02e]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer"
          >
            <span>{loading ? 'Verifying Credentials...' : 'Sign In to Admin Dashboard'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 flex items-start gap-2.5 text-[11px] text-slate-400 leading-relaxed">
          <Terminal className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
          <span>
            Setting up your store owner account? Run{' '}
            <code className="font-mono text-sky-300">npm run setup:admin</code> inside the{' '}
            <code className="font-mono text-slate-200">backend/</code> directory on the server.
          </span>
        </div>
      </motion.div>
    </div>
  );
}
