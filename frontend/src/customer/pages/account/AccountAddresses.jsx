import React, { useCallback, useEffect, useState } from 'react';
import {
  MapPin,
  Plus,
  Pencil,
  Trash2,
  Star,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import { useStore } from '../../../shared/contexts/StoreContext';
import {
  fetchSavedAddresses,
  createSavedAddress,
  updateSavedAddress,
  setDefaultSavedAddress,
  deleteSavedAddress,
} from '../../../shared/api/api';
import { PHONE_CHARS_REGEX } from '../../../shared/utils/passwordStrength';

const COUNTRIES = [
  'United States',
  'Sri Lanka',
  'United Kingdom',
  'Canada',
  'Australia',
  'Germany',
  'France',
  'India',
  'Singapore',
  'United Arab Emirates',
  'Japan',
];

const EMPTY_ADDRESS = {
  label: 'Home',
  fullName: '',
  phone: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  district: '',
  postalCode: '',
  country: 'United States',
  isDefault: false,
};

export default function AccountAddresses() {
  const { user, notify } = useStore();
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_ADDRESS);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAddresses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchSavedAddresses();
      setAddresses(Array.isArray(res) ? res : []);
    } catch {
      setAddresses([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  const openCreateForm = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_ADDRESS,
      fullName: user?.name || '',
      phone: user?.phone || '',
      isDefault: addresses.length === 0,
    });
    setFieldErrors({});
    setFormError('');
    setFormOpen(true);
  };

  const openEditForm = (addr) => {
    setEditingId(addr.id);
    setForm({
      label: addr.label || 'Home',
      fullName: addr.fullName || '',
      phone: addr.phone || '',
      addressLine1: addr.addressLine1 || '',
      addressLine2: addr.addressLine2 || '',
      city: addr.city || '',
      district: addr.district || '',
      postalCode: addr.postalCode || '',
      country: addr.country || 'United States',
      isDefault: Boolean(addr.isDefault),
    });
    setFieldErrors({});
    setFormError('');
    setFormOpen(true);
  };

  const validateAddress = () => {
    const errs = {};
    if (!form.label.trim()) errs.label = 'Label is required.';
    if (form.fullName.trim().length < 2) errs.fullName = 'Recipient full name is required.';
    const digits = form.phone.trim().replace(/\D/g, '');
    if (!PHONE_CHARS_REGEX.test(form.phone.trim()) || digits.length < 7 || digits.length > 15) {
      errs.phone = 'Enter a valid phone number (7–15 digits).';
    }
    if (form.addressLine1.trim().length < 4) {
      errs.addressLine1 = 'Street address line 1 is required.';
    }
    if (form.city.trim().length < 2) errs.city = 'City is required.';
    if (form.district.trim().length < 2) errs.district = 'District / State is required.';
    if (form.postalCode.trim().length < 3 || form.postalCode.trim().length > 12) {
      errs.postalCode = 'Enter a valid postal code (3–12 chars).';
    }
    if (form.country.trim().length < 2) errs.country = 'Select a country.';

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!validateAddress()) return;

    setSaving(true);
    try {
      if (editingId) {
        await updateSavedAddress(editingId, form);
        notify('Shipping address updated!');
      } else {
        await createSavedAddress(form);
        notify('New shipping address saved!');
      }
      setFormOpen(false);
      setEditingId(null);
      await loadAddresses();
    } catch (err) {
      setFormError(err.message || 'Unable to save shipping address.');
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (id) => {
    try {
      const list = await setDefaultSavedAddress(id);
      if (Array.isArray(list)) setAddresses(list);
      else await loadAddresses();
      notify('Default shipping address updated!');
    } catch (err) {
      notify(err.message || 'Could not set default address', 'info');
    }
  };

  const handleDelete = async (addr) => {
    try {
      const res = await deleteSavedAddress(addr.id);
      if (Array.isArray(res?.addresses)) setAddresses(res.addresses);
      else await loadAddresses();
      notify(`Deleted "${addr.label}" address`, 'info');
    } catch (err) {
      notify(err.message || 'Could not delete address', 'info');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Saved Addresses</h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage your delivery addresses and choose a default destination for faster checkout.
          </p>
        </div>

        {!formOpen && (
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add New Address
          </button>
        )}
      </div>

      {/* Add / Edit Address Form */}
      {formOpen && (
        <form
          onSubmit={handleSave}
          noValidate
          className="glass-card rounded-3xl p-6 sm:p-8 border border-sky-400/30 space-y-5"
        >
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <h2 className="text-lg font-bold text-white">
              {editingId ? 'Edit Shipping Address' : 'Add Shipping Address'}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Address Label *
              </label>
              <input
                type="text"
                placeholder="Home / Office / Studio"
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
              {fieldErrors.label && (
                <p className="text-xs text-rose-400 mt-1">{fieldErrors.label}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Recipient Full Name *
              </label>
              <input
                type="text"
                placeholder="Elena Vance"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
              {fieldErrors.fullName && (
                <p className="text-xs text-rose-400 mt-1">{fieldErrors.fullName}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Phone Number *
              </label>
              <input
                type="tel"
                placeholder="+1 (555) 234-8910"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
              {fieldErrors.phone && (
                <p className="text-xs text-rose-400 mt-1">{fieldErrors.phone}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Address Line 1 *
              </label>
              <input
                type="text"
                placeholder="742 Evergreen Boulevard"
                value={form.addressLine1}
                onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
                className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
              {fieldErrors.addressLine1 && (
                <p className="text-xs text-rose-400 mt-1">{fieldErrors.addressLine1}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Address Line 2 <span className="text-slate-500">(Optional)</span>
              </label>
              <input
                type="text"
                placeholder="Apt, Suite, Floor"
                value={form.addressLine2}
                onChange={(e) => setForm({ ...form, addressLine2: e.target.value })}
                className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">City *</label>
              <input
                type="text"
                placeholder="San Francisco"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
              {fieldErrors.city && <p className="text-xs text-rose-400 mt-1">{fieldErrors.city}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                District / State *
              </label>
              <input
                type="text"
                placeholder="California"
                value={form.district}
                onChange={(e) => setForm({ ...form, district: e.target.value })}
                className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
              {fieldErrors.district && (
                <p className="text-xs text-rose-400 mt-1">{fieldErrors.district}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Postal Code *
              </label>
              <input
                type="text"
                placeholder="94107"
                value={form.postalCode}
                onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              />
              {fieldErrors.postalCode && (
                <p className="text-xs text-rose-400 mt-1">{fieldErrors.postalCode}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Country *</label>
              <select
                value={form.country}
                onChange={(e) => setForm({ ...form, country: e.target.value })}
                className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
              >
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
              className="w-4 h-4 rounded accent-[#b4f02e]"
            />
            <span>Set as my default shipping address for checkout</span>
          </label>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingId ? 'Update Address' : 'Save Address'}
            </button>
          </div>
        </form>
      )}

      {/* Address Cards */}
      {loading ? (
        <div className="glass-card rounded-3xl p-12 text-center text-sm text-slate-400 border border-white/10">
          Loading saved addresses...
        </div>
      ) : addresses.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center space-y-4 border border-white/10">
          <MapPin className="w-10 h-10 text-sky-400 mx-auto" />
          <h2 className="text-xl font-bold text-white">No Saved Addresses Yet</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Add your home or work shipping address so you can select it in one click during
            checkout.
          </p>
          {!formOpen && (
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#b4f02e] text-[#04101d] font-bold text-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Your First Address
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className={`glass-card rounded-2xl p-5 border flex flex-col justify-between gap-4 ${
                addr.isDefault ? 'border-[#b4f02e]/50' : 'border-white/10'
              }`}
            >
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <span className="px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30 font-bold uppercase text-[11px]">
                    {addr.label}
                  </span>
                  {addr.isDefault && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#b4f02e]/15 text-[#b4f02e] border border-[#b4f02e]/35 font-bold text-[11px]">
                      <CheckCircle2 className="w-3 h-3" /> Default
                    </span>
                  )}
                </div>

                <p className="text-sm font-bold text-white pt-1">{addr.fullName}</p>
                <p className="text-slate-300">{addr.addressLine1}</p>
                {addr.addressLine2 && <p className="text-slate-300">{addr.addressLine2}</p>}
                <p className="text-slate-300">
                  {[addr.city, addr.district, addr.postalCode].filter(Boolean).join(', ')}
                </p>
                <p className="text-slate-200 font-semibold">{addr.country}</p>
                <p className="text-slate-400 pt-1">Phone: {addr.phone}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10 text-xs">
                {!addr.isDefault ? (
                  <button
                    type="button"
                    onClick={() => handleSetDefault(addr.id)}
                    className="inline-flex items-center gap-1 text-sky-300 hover:text-[#b4f02e] font-bold cursor-pointer"
                  >
                    <Star className="w-3.5 h-3.5" /> Set Default
                  </button>
                ) : (
                  <span className="text-slate-500 font-medium">Primary Checkout Address</span>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditForm(addr)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white font-semibold cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(addr)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
