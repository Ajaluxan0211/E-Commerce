import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  TicketPercent,
  Plus,
  Pencil,
  Trash2,
  X,
  AlertCircle,
  Calendar,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  adminFetchPromos,
  adminCreatePromo,
  adminUpdatePromo,
  adminTogglePromo,
  adminDeletePromo,
} from '../../shared/api/api';

const EMPTY_PROMO = {
  code: '',
  description: '',
  discountType: 'percentage',
  discountValue: '15',
  minOrder: '0',
  maxDiscount: '',
  startsAt: '',
  expiresAt: '',
  usageLimit: '',
  active: true,
};

export default function Coupons() {
  const { siteSettings, refreshProducts, notify } = useStore();
  const currency = siteSettings?.currency_symbol || '$';

  const [promos, setPromos] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_PROMO);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadPromos = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetchPromos();
      setPromos(Array.isArray(res) ? res : []);
    } catch (err) {
      notify(err.message || 'Could not load coupons', 'info');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadPromos();
  }, [loadPromos]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_PROMO);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setForm({
      code: p.code,
      description: p.description || '',
      discountType: p.discountType || 'percentage',
      discountValue: String(p.discountValue ?? p.discountPercent ?? 10),
      minOrder: String(p.minOrder ?? 0),
      maxDiscount: p.maxDiscount ? String(p.maxDiscount) : '',
      startsAt: p.startsAt ? p.startsAt.slice(0, 10) : '',
      expiresAt: p.expiresAt ? p.expiresAt.slice(0, 10) : '',
      usageLimit: p.usageLimit ? String(p.usageLimit) : '',
      active: Boolean(p.active),
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        description: form.description.trim(),
        discountType: form.discountType,
        discountValue: Number(form.discountValue),
        minOrder: Number(form.minOrder) || 0,
        maxDiscount: form.maxDiscount !== '' ? Number(form.maxDiscount) : null,
        startsAt: form.startsAt || null,
        expiresAt: form.expiresAt || null,
        usageLimit: form.usageLimit !== '' ? Number(form.usageLimit) : null,
        active: Boolean(form.active),
      };

      if (editing) {
        await adminUpdatePromo(editing.id, payload);
        notify(`Updated coupon ${payload.code}!`);
      } else {
        await adminCreatePromo(payload);
        notify(`Created coupon ${payload.code}!`);
      }

      setModalOpen(false);
      await Promise.all([loadPromos(), refreshProducts()]);
    } catch (err) {
      setFormError(err.message || 'Failed to save coupon');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (p) => {
    try {
      await adminTogglePromo(p.id, !p.active);
      notify(`${p.code} is now ${!p.active ? 'Active' : 'Deactivated'}`);
      await Promise.all([loadPromos(), refreshProducts()]);
    } catch (err) {
      notify(err.message || 'Could not update coupon status', 'info');
    }
  };

  const executeDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await adminDeletePromo(deleteTarget.id);
      notify(`Deleted coupon ${deleteTarget.code}`, 'info');
      setDeleteTarget(null);
      await Promise.all([loadPromos(), refreshProducts()]);
    } catch (err) {
      notify(err.message || 'Could not delete coupon', 'info');
    } finally {
      setDeleteBusy(false);
    }
  };

  const getPromoLifecycleState = (p) => {
    if (!p.active) return { label: 'Paused', cls: 'bg-slate-600/30 text-slate-300' };
    const now = Date.now();
    if (p.startsAt && new Date(p.startsAt).getTime() > now) {
      return { label: 'Scheduled', cls: 'bg-sky-500/20 text-sky-300' };
    }
    if (p.expiresAt) {
      const expStr = p.expiresAt.length === 10 ? `${p.expiresAt}T23:59:59.999Z` : p.expiresAt;
      if (new Date(expStr).getTime() < now) {
        return { label: 'Expired', cls: 'bg-rose-500/20 text-rose-300' };
      }
    }
    if (p.usageLimit && p.usageCount >= p.usageLimit) {
      return { label: 'Limit Reached', cls: 'bg-amber-500/20 text-amber-300' };
    }
    return { label: 'Active', cls: 'bg-emerald-500/20 text-emerald-300' };
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            Coupons & Promotions ({promos.length})
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Configure percentage or fixed discounts, minimum order thresholds, maximum caps, date
            windows, and redemption limits.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" /> Create Coupon
        </button>
      </div>

      {loading ? (
        <div className="glass-card rounded-2xl p-12 text-center text-sm text-slate-400">
          Loading coupons...
        </div>
      ) : promos.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center text-sm text-slate-400">
          No promotional coupons created yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {promos.map((p) => {
            const state = getPromoLifecycleState(p);
            const usagePct = p.usageLimit
              ? Math.min(100, Math.round((p.usageCount / p.usageLimit) * 100))
              : 0;

            return (
              <div
                key={p.id}
                className="glass-card rounded-2xl p-6 border border-white/10 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <TicketPercent className="w-5 h-5 text-[#b4f02e]" />
                      <span className="font-mono text-lg font-bold text-white">{p.code}</span>
                    </div>
                    <span
                      className={`text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full ${state.cls}`}
                    >
                      {state.label}
                    </span>
                  </div>

                  <p className="text-base font-bold text-[#b4f02e]">
                    {p.discountType === 'fixed'
                      ? `${currency}${Number(p.discountValue).toFixed(2)} Fixed Discount`
                      : `${p.discountValue}% Off Order`}
                    {p.maxDiscount
                      ? ` (Up to ${currency}${Number(p.maxDiscount).toFixed(2)})`
                      : ''}
                  </p>

                  {p.description && <p className="text-xs text-slate-300">{p.description}</p>}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 pt-1">
                    <span>
                      Min Purchase:{' '}
                      <strong className="text-slate-200">
                        {p.minOrder > 0 ? `${currency}${p.minOrder}` : 'None'}
                      </strong>
                    </span>
                    {(p.startsAt || p.expiresAt) && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-sky-400" />
                        {p.startsAt ? p.startsAt.slice(0, 10) : 'Now'} →{' '}
                        {p.expiresAt ? p.expiresAt.slice(0, 10) : 'No expiry'}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 pt-1">
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>Redemptions</span>
                      <span className="text-white font-semibold">
                        {p.usageCount} {p.usageLimit ? `/ ${p.usageLimit} limit` : 'used (Unlimited)'}
                      </span>
                    </div>
                    {p.usageLimit && (
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-sky-500 to-[#b4f02e]"
                          style={{ width: `${usagePct}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggle(p)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      p.active
                        ? 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                        : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    }`}
                  >
                    {p.active ? 'Deactivate' : 'Activate'}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(p)}
                      className="p-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Coupon Modal */}
      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalOpen(false)}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#091224] border border-white/15 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-white">
                  {editing ? `Edit Coupon ${editing.code}` : 'Create Promotional Coupon'}
                </h3>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {formError && (
                <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Coupon Code *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="SUMMER25"
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Discount Type *
                    </label>
                    <select
                      value={form.discountType}
                      onChange={(e) => setForm({ ...form, discountType: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    >
                      <option value="percentage">Percentage (%)</option>
                      <option value="fixed">Fixed Amount ({currency})</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Campaign Description
                  </label>
                  <input
                    type="text"
                    placeholder="Optional campaign note..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      {form.discountType === 'fixed'
                        ? `Discount (${currency}) *`
                        : 'Discount (%) *'}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      max={form.discountType === 'percentage' ? '90' : undefined}
                      required
                      value={form.discountValue}
                      onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Min Purchase ({currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.minOrder}
                      onChange={(e) => setForm({ ...form, minOrder: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Max Cap ({currency}, opt)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      placeholder="No limit"
                      value={form.maxDiscount}
                      onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={form.startsAt}
                      onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Expiry Date
                    </label>
                    <input
                      type="date"
                      value={form.expiresAt}
                      onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Usage Limit
                    </label>
                    <input
                      type="number"
                      min="1"
                      placeholder="Unlimited"
                      value={form.usageLimit}
                      onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
                      className="w-full bg-[#101c34] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm({ ...form, active: e.target.checked })}
                    className="w-4 h-4 rounded accent-[#b4f02e]"
                  />
                  <span>Coupon is active and redeemable</span>
                </label>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-white/5 text-xs font-bold text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Coupon'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete coupon "${deleteTarget?.code}"?`}
        description="Customers will no longer be able to apply this coupon code during cart or checkout."
        confirmLabel="Delete Coupon"
        busy={deleteBusy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={executeDelete}
      />
    </div>
  );
}
