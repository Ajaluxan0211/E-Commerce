import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  Check,
} from 'lucide-react';
import { resetPasswordWithToken, verifyResetToken } from '../../shared/api/api';
import { useStore } from '../../shared/contexts/StoreContext';
import { evaluatePasswordStrength } from '../../shared/utils/passwordStrength';

export default function ResetPassword() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useStore();

  const urlToken = searchParams.get('token') || '';
  const [tokenInput, setTokenInput] = useState(urlToken);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [verifyingToken, setVerifyingToken] = useState(Boolean(urlToken));
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!urlToken) return;
    setTokenInput(urlToken);
    setVerifyingToken(true);
    verifyResetToken(urlToken)
      .then(() => setErrorMsg(''))
      .catch((err) => {
        setErrorMsg(err.message || 'This password reset link is invalid or has expired.');
      })
      .finally(() => setVerifyingToken(false));
  }, [urlToken]);

  const strength = evaluatePasswordStrength(password);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanToken = tokenInput.trim();
    if (cleanToken.length < 32) {
      setErrorMsg('Please provide a valid password reset token from your reset email.');
      return;
    }
    if (!strength.isValidMinimum) {
      setErrorMsg('New password must be at least 8 characters and include letters and numbers.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('New password and confirm password do not match.');
      return;
    }

    setLoading(true);
    try {
      await resetPasswordWithToken({
        token: cleanToken,
        password,
        confirmPassword,
      });
      notify('Password reset successful! Please sign in with your new password.');
      navigate('/login', { state: { resetSuccess: true }, replace: true });
    } catch (err) {
      setErrorMsg(err.message || 'Could not reset password. The token may be invalid or expired.');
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
          <h1 className="text-xl sm:text-2xl font-bold text-white pt-2">Set a New Password</h1>
          <p className="text-xs text-slate-400">
            Verify your single-use recovery token and choose a strong new password. All existing
            sessions on other devices will be signed out automatically.
          </p>
        </div>

        {verifyingToken && (
          <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-400/25 text-xs text-sky-200">
            Verifying reset link validity...
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p>{errorMsg}</p>
              <Link
                to="/forgot-password"
                className="inline-block mt-1 font-bold text-[#b4f02e] underline"
              >
                Request a fresh reset link →
              </Link>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {!urlToken && (
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Verification Reset Token
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  placeholder="Paste the verification token from your email"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  className="w-full bg-[#0e182c] border border-white/10 rounded-xl pl-10 pr-4 py-3 text-xs font-mono text-white placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              New Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPass ? 'text' : 'password'}
                required
                autoComplete="new-password"
                placeholder="At least 8 characters with letters & numbers"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-[#0e182c] border border-white/10 rounded-xl pl-10 pr-11 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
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

            <div className="mt-2 space-y-1.5">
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
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Confirm New Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showConfirmPass ? 'text' : 'password'}
                required
                autoComplete="new-password"
                placeholder="Re-enter your new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full bg-[#0e182c] border border-white/10 rounded-xl pl-10 pr-11 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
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
            {passwordsMatch && (
              <p className="text-xs text-emerald-300 mt-1 inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Passwords match
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading || verifyingToken}
            className="w-full py-3.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer"
          >
            <span>{loading ? 'Updating Password...' : 'Confirm New Password'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </motion.div>
    </div>
  );
}
