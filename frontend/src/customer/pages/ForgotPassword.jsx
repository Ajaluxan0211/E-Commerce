import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mail, ArrowLeft, ArrowRight, CheckCircle2, AlertCircle, ShieldCheck } from 'lucide-react';
import { requestPasswordReset } from '../../shared/api/api';
import { EMAIL_REGEX } from '../../shared/utils/passwordStrength';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedMsg, setSubmittedMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    const clean = email.trim();
    if (!EMAIL_REGEX.test(clean)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await requestPasswordReset(clean);
      setSubmittedMsg(
        res?.message ||
          'If an active customer account matches that email address, password reset instructions have been sent.'
      );
    } catch (err) {
      setErrorMsg(err.message || 'Unable to process password reset request right now.');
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
        <div className="space-y-1.5">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
          </Link>
          <h1 className="text-xl sm:text-2xl font-bold text-white pt-2">Reset Your Password</h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            Enter the email address associated with your AUREXA customer account. If verified, a
            single-use reset token (valid for 15 minutes) is issued via your configured mail
            delivery channel.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {submittedMsg ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-400/30 text-xs text-emerald-100 space-y-2">
              <div className="flex items-center gap-2 font-bold text-white text-sm">
                <CheckCircle2 className="w-4 h-4 text-[#b4f02e] shrink-0" />
                <span>Reset Request Processed</span>
              </div>
              <p className="leading-relaxed">{submittedMsg}</p>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#0b1528] border border-white/10 text-xs text-slate-300 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <span>
                For your security, reset tokens are cryptographically hashed and never displayed in
                the browser. Already received a reset code via email?{' '}
                <Link to="/reset-password" className="font-bold text-[#b4f02e] underline">
                  Complete password reset →
                </Link>
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setSubmittedMsg('');
                setEmail('');
              }}
              className="w-full py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 cursor-pointer"
            >
              Send to a Different Email
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Registered Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#0e182c] border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer"
            >
              <span>{loading ? 'Processing Request...' : 'Send Password Reset Link'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <p className="text-center text-xs text-slate-400 pt-1">
              Have a reset token from your email?{' '}
              <Link to="/reset-password" className="font-semibold text-sky-400 hover:underline">
                Enter Reset Token
              </Link>
            </p>
          </form>
        )}
      </motion.div>
    </div>
  );
}
