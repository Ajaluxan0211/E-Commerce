import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldCheck, Lock, Mail, ArrowRight, ArrowLeft } from 'lucide-react';
import { useStore } from '../../context/StoreContext';

export default function AdminLogin() {
  const navigate = useNavigate();
  const { isAdmin, adminLogin, notify } = useStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isAdmin) {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [isAdmin, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await adminLogin({ email, password });
      notify('Authenticated — Welcome to Aurexa Admin Dashboard');
      navigate('/admin/dashboard', { replace: true });
    } catch (err) {
      notify(err.message || 'Invalid administrator credentials', 'info');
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
            Sign in with administrator credentials to access dashboard analytics, inventory, and
            order verification.
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#b4f02e]/10 border border-[#b4f02e]/30 flex items-center justify-between gap-3 text-xs">
          <div>
            <p className="font-bold text-[#b4f02e]">Seeded Admin Credentials</p>
            <p className="font-mono text-slate-300 mt-0.5">admin@aurexa.com • Admin@123</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEmail('admin@aurexa.com');
              setPassword('Admin@123');
            }}
            className="px-3 py-1.5 rounded-xl bg-[#b4f02e] text-[#04101d] font-bold shrink-0 cursor-pointer"
          >
            Auto-Fill
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              required
              placeholder="Admin Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#0c1629] border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#b4f02e]"
            />
          </div>

          <div className="relative">
            <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              required
              placeholder="Admin Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-[#0c1629] border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#b4f02e]"
            />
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
      </motion.div>
    </div>
  );
}
