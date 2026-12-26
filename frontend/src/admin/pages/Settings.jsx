import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Store,
  DollarSign,
  Truck,
  Settings as SettingsIcon,
  Save,
  AlertCircle,
  CheckCircle2,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  Check,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import { adminFetchSettings, adminUpdateSettings } from '../../shared/api/api';
import { evaluatePasswordStrength } from '../../shared/utils/passwordStrength';

const CURRENCIES = [
  { code: 'USD', symbol: '$', label: 'USD ($) — US Dollar' },
  { code: 'EUR', symbol: '€', label: 'EUR (€) — Euro' },
  { code: 'GBP', symbol: '£', label: 'GBP (£) — British Pound' },
  { code: 'LKR', symbol: 'Rs.', label: 'LKR (Rs.) — Sri Lankan Rupee' },
  { code: 'CAD', symbol: 'CA$', label: 'CAD (CA$) — Canadian Dollar' },
  { code: 'AUD', symbol: 'A$', label: 'AUD (A$) — Australian Dollar' },
];

export default function Settings() {
  const location = useLocation();
  const { user, siteSettings, refreshSettings, changePassword, notify } = useStore();

  const [form, setForm] = useState({
    store_name: 'AUREXA',
    support_email: 'concierge@aurexa.com',
    support_phone: '+1 (800) 555-0199',
    store_address: '742 Evergreen Audio Blvd, San Francisco, CA',
    currency_code: 'USD',
    currency_symbol: '$',
    tax_rate_percent: '0',
    standard_shipping_fee: '12',
    express_shipping_fee: '24',
    free_shipping_threshold: '150',
    low_stock_threshold: '10',
    order_processing_note: 'Orders verified within 2–4 business hours',
    store_status: 'live',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Administrator Password Change State (reuses authenticated /api/auth/change-password)
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwFeedback, setPwFeedback] = useState(null);

  const pwStrength = evaluatePasswordStrength(pwForm.newPassword);
  const pwMatch =
    pwForm.confirmPassword.length > 0 && pwForm.newPassword === pwForm.confirmPassword;

  useEffect(() => {
    if (!loading && location.hash === '#security') {
      const el = document.getElementById('security');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [loading, location.hash]);

  const handleAdminPasswordSubmit = async (e) => {
    e.preventDefault();
    setPwFeedback(null);

    if (!pwForm.currentPassword) {
      setPwFeedback({ type: 'error', text: 'Enter your current administrator password.' });
      return;
    }
    if (!pwStrength.isValidMinimum) {
      setPwFeedback({
        type: 'error',
        text: 'New password must be at least 8 characters and include both letters and numbers.',
      });
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwFeedback({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }

    setPwSaving(true);
    try {
      const res = await changePassword(pwForm);
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      const msg =
        res?.message ||
        'Administrator password updated! All previous sessions on other browsers have been revoked.';
      setPwFeedback({ type: 'success', text: msg });
      notify('Administrator password updated');
    } catch (err) {
      const msg = err.message || 'Could not update administrator password.';
      setPwFeedback({ type: 'error', text: msg });
      notify(msg, 'info');
    } finally {
      setPwSaving(false);
    }
  };

  useEffect(() => {
    adminFetchSettings()
      .then((res) => {
        if (res && typeof res === 'object') {
          setForm((prev) => ({ ...prev, ...res }));
        }
      })
      .catch(() => {
        setForm((prev) => ({ ...prev, ...siteSettings }));
      })
      .finally(() => setLoading(false));
  }, [siteSettings]);

  const handleCurrencySelect = (code) => {
    const match = CURRENCIES.find((c) => c.code === code) || CURRENCIES[0];
    setForm((prev) => ({
      ...prev,
      currency_code: match.code,
      currency_symbol: match.symbol,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const updated = await adminUpdateSettings(form);
      setForm((prev) => ({ ...prev, ...updated }));
      await refreshSettings();
      const msg = 'Store settings saved and synchronized with Cart & Checkout!';
      setFeedback({ type: 'success', text: msg });
      notify(msg);
    } catch (err) {
      const msg = err.message || 'Failed to update store settings';
      setFeedback({ type: 'error', text: msg });
      notify(msg, 'info');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="glass-card rounded-2xl p-12 text-center text-sm text-slate-400">
        Loading store configuration...
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">Store Settings</h1>
        <p className="text-sm text-slate-400 mt-1">
          Configure store identity, currency, tax rate, delivery charges, and operational rules.
          Changes immediately apply to customer Cart and Checkout calculations.
        </p>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-center gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
              : 'bg-rose-500/10 border-rose-400/35 text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#b4f02e] shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 1. Store Identity & Contact */}
        <div className="glass-card rounded-2xl p-6 border border-white/10 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2 pb-2 border-b border-white/10">
            <Store className="w-4 h-4 text-sky-400" /> Store Identity & Contact Information
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Store Name *
              </label>
              <input
                type="text"
                required
                value={form.store_name}
                onChange={(e) => setForm({ ...form, store_name: e.target.value })}
                className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Support Email *
              </label>
              <input
                type="email"
                required
                value={form.support_email}
                onChange={(e) => setForm({ ...form, support_email: e.target.value })}
                className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Support Phone
              </label>
              <input
                type="text"
                value={form.support_phone}
                onChange={(e) => setForm({ ...form, support_phone: e.target.value })}
                className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Store Headquarters / Footer Address
            </label>
            <input
              type="text"
              value={form.store_address}
              onChange={(e) => setForm({ ...form, store_address: e.target.value })}
              className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>

        {/* 2. Currency & Tax */}
        <div className="glass-card rounded-2xl p-6 border border-white/10 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2 pb-2 border-b border-white/10">
            <DollarSign className="w-4 h-4 text-[#b4f02e]" /> Currency & Tax Settings
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Currency</label>
              <select
                value={form.currency_code}
                onChange={(e) => handleCurrencySelect(e.target.value)}
                className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Currency Symbol
              </label>
              <input
                type="text"
                value={form.currency_symbol}
                onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })}
                className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Applicable Tax Rate (%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="50"
                value={form.tax_rate_percent}
                onChange={(e) => setForm({ ...form, tax_rate_percent: e.target.value })}
                className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>
        </div>

        {/* 3. Delivery Charges & Threshold */}
        <div className="glass-card rounded-2xl p-6 border border-white/10 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2 pb-2 border-b border-white/10">
            <Truck className="w-4 h-4 text-sky-400" /> Delivery Charges & Free-Shipping Threshold
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Standard Delivery Charge ({form.currency_symbol})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.standard_shipping_fee}
                onChange={(e) => setForm({ ...form, standard_shipping_fee: e.target.value })}
                className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Express Delivery Charge ({form.currency_symbol})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.express_shipping_fee}
                onChange={(e) => setForm({ ...form, express_shipping_fee: e.target.value })}
                className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Free Standard Delivery Threshold ({form.currency_symbol})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.free_shipping_threshold}
                onChange={(e) => setForm({ ...form, free_shipping_threshold: e.target.value })}
                className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          <p className="text-xs text-slate-400">
            Checkout formula preview: Orders ≥{' '}
            <strong className="text-white">
              {form.currency_symbol}
              {form.free_shipping_threshold}
            </strong>{' '}
            receive <strong className="text-[#b4f02e]">FREE Standard Delivery</strong> (or{' '}
            {form.currency_symbol}
            {form.standard_shipping_fee} Express Priority upgrade).
          </p>
        </div>

        {/* 4. Operational Settings */}
        <div className="glass-card rounded-2xl p-6 border border-white/10 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2 pb-2 border-b border-white/10">
            <SettingsIcon className="w-4 h-4 text-emerald-400" /> Store Operational Settings
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Low-Stock Alert Threshold (Units)
              </label>
              <input
                type="number"
                min="1"
                max="500"
                value={form.low_stock_threshold}
                onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })}
                className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Operational Status
              </label>
              <select
                value={form.store_status}
                onChange={(e) => setForm({ ...form, store_status: e.target.value })}
                className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              >
                <option value="live">Live & Accepting Orders</option>
                <option value="high_volume">High-Volume Fulfillment Notice</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Order Processing SLA Note
              </label>
              <input
                type="text"
                value={form.order_processing_note}
                onChange={(e) => setForm({ ...form, order_processing_note: e.target.value })}
                className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm shadow-[0_8px_24px_rgba(180,240,46,0.25)] cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving Settings...' : 'Save All Store Settings'}
          </button>
        </div>
      </form>

      {/* 5. Administrator Account Security — Change Password */}
      <form
        id="security"
        onSubmit={handleAdminPasswordSubmit}
        noValidate
        className="glass-card rounded-2xl p-6 border border-white/10 space-y-5 scroll-mt-24"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#b4f02e]" /> Administrator Password & Session
            Security
          </h2>
          {user?.email && (
            <span className="text-xs font-mono text-sky-300 bg-sky-500/10 border border-sky-400/25 px-3 py-1 rounded-full">
              {user.email}
            </span>
          )}
        </div>

        <p className="text-xs text-slate-400">
          Update your administrator password using bcrypt hashing. Changing your password
          automatically increments your account security version and revokes older tokens across
          all other devices.
        </p>

        {pwFeedback && (
          <div
            className={`p-4 rounded-2xl border text-xs flex items-center gap-2.5 ${
              pwFeedback.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
                : 'bg-rose-500/10 border-rose-400/35 text-rose-200'
            }`}
          >
            {pwFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#b4f02e] shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{pwFeedback.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Current Password *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showCurrentPw ? 'text' : 'password'}
                required
                autoComplete="current-password"
                placeholder="Current password"
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                className="w-full bg-[#0b1426] border border-white/10 rounded-xl pl-10 pr-10 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPw((p) => !p)}
                aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300">
              New Password *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showNewPw ? 'text' : 'password'}
                required
                autoComplete="new-password"
                placeholder="8+ chars, letters & numbers"
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                className="w-full bg-[#0b1426] border border-white/10 rounded-xl pl-10 pr-10 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={() => setShowNewPw((p) => !p)}
                aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="space-y-1 pt-0.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Strength</span>
                <span className={`font-bold ${pwStrength.textClass}`}>{pwStrength.label}</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {[1, 2, 3, 4].map((bar) => (
                  <div
                    key={bar}
                    className={`h-1 rounded-full ${
                      pwStrength.score >= bar ? pwStrength.colorClass : 'bg-white/10'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Confirm New Password *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showConfirmPw ? 'text' : 'password'}
                required
                autoComplete="new-password"
                placeholder="Re-enter new password"
                value={pwForm.confirmPassword}
                onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                className="w-full bg-[#0b1426] border border-white/10 rounded-xl pl-10 pr-10 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPw((p) => !p)}
                aria-label={showConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {pwMatch && (
              <p className="text-[11px] text-emerald-300 mt-1 inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Passwords match
              </p>
            )}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={pwSaving}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-bold text-xs sm:text-sm cursor-pointer disabled:opacity-50"
          >
            <Lock className="w-4 h-4" />
            {pwSaving ? 'Updating Password...' : 'Update Administrator Password'}
          </button>
        </div>
      </form>
    </div>
  );
}
