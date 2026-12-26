import React, { useState } from 'react';
import {
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Check,
} from 'lucide-react';
import { useStore } from '../../../shared/contexts/StoreContext';
import { evaluatePasswordStrength } from '../../../shared/utils/passwordStrength';

export default function AccountPassword() {
  const { changePassword, notify } = useStore();
  const [form, setForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const strength = evaluatePasswordStrength(form.newPassword);
  const passwordsMatch =
    form.confirmPassword.length > 0 && form.newPassword === form.confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback(null);

    if (!form.currentPassword) {
      setFeedback({ type: 'error', text: 'Please enter your current password.' });
      return;
    }
    if (!strength.isValidMinimum) {
      setFeedback({
        type: 'error',
        text: 'New password must be at least 8 characters and include letters and numbers.',
      });
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      setFeedback({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }

    setSaving(true);
    try {
      const res = await changePassword(form);
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      const msg = res?.message || 'Password changed successfully!';
      setFeedback({ type: 'success', text: msg });
      notify(msg);
    } catch (err) {
      const msg = err.message || 'Unable to update password.';
      setFeedback({ type: 'error', text: msg });
      notify(msg, 'info');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">Change Password</h1>
        <p className="text-sm text-slate-400 mt-1">
          Keep your AUREXA account secure. Changing your password automatically invalidates older
          sessions on other browsers.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="glass-card rounded-3xl p-6 sm:p-8 border border-white/10 space-y-5"
      >
        <div className="flex items-center gap-2.5 pb-3 border-b border-white/10">
          <ShieldCheck className="w-5 h-5 text-[#b4f02e]" />
          <h2 className="text-base font-bold text-white">Update Account Password</h2>
        </div>

        {feedback && (
          <div
            className={`p-4 rounded-2xl border text-xs flex items-start gap-2.5 ${
              feedback.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
                : 'bg-rose-500/10 border-rose-400/35 text-rose-200'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#b4f02e] shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
            Current Password <span className="text-rose-400">*</span>
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type={showCurrent ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={form.currentPassword}
              onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
              placeholder="Enter current password"
              className="w-full bg-[#0c1629] border border-white/10 rounded-xl pl-10 pr-11 py-3 text-sm text-white focus:outline-none focus:border-sky-500"
            />
            <button
              type="button"
              onClick={() => setShowCurrent((p) => !p)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            >
              {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
            New Password <span className="text-rose-400">*</span>
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type={showNew ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={form.newPassword}
              onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
              placeholder="At least 8 characters with letters & numbers"
              className="w-full bg-[#0c1629] border border-white/10 rounded-xl pl-10 pr-11 py-3 text-sm text-white focus:outline-none focus:border-sky-500"
            />
            <button
              type="button"
              onClick={() => setShowNew((p) => !p)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            >
              {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="mt-2.5 space-y-1.5">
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
            Confirm New Password <span className="text-rose-400">*</span>
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type={showConfirm ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              placeholder="Re-enter new password"
              className="w-full bg-[#0c1629] border border-white/10 rounded-xl pl-10 pr-11 py-3 text-sm text-white focus:outline-none focus:border-sky-500"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((p) => !p)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            >
              {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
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
          disabled={saving}
          className="px-6 py-3.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <Lock className="w-4 h-4" />
          {saving ? 'Updating Password...' : 'Save New Password'}
        </button>
      </form>
    </div>
  );
}
