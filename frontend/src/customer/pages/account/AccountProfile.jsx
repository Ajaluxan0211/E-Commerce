import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  User,
  Mail,
  Phone,
  Save,
  Camera,
  Trash2,
  Lock,
  KeyRound,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useStore } from '../../../shared/contexts/StoreContext';
import { resolveAssetUrl } from '../../../shared/api/api';
import { EMAIL_REGEX, PHONE_CHARS_REGEX } from '../../../shared/utils/passwordStrength';

export default function AccountProfile() {
  const { user, updateProfile, uploadAvatar, removeAvatar, notify } = useStore();
  const fileInputRef = useRef(null);

  const [form, setForm] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    currentPassword: '',
  });
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (user) {
      setForm((prev) => ({
        ...prev,
        name: user.name || '',
        email: user.email || '',
        phone: user.phone || '',
        currentPassword: '',
      }));
    }
  }, [user]);

  const emailModified =
    Boolean(user?.email) &&
    form.email.trim().toLowerCase() !== String(user.email).trim().toLowerCase();

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setFeedback({ type: 'error', text: 'Profile image must be 3 MB or smaller.' });
      return;
    }

    setAvatarBusy(true);
    setFeedback(null);
    try {
      await uploadAvatar(file);
      setFeedback({ type: 'success', text: 'Profile image updated!' });
      notify('Profile photo updated!');
    } catch (err) {
      const msg = err.message || 'Could not upload profile photo.';
      setFeedback({ type: 'error', text: msg });
      notify(msg, 'info');
    } finally {
      setAvatarBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarBusy(true);
    setFeedback(null);
    try {
      await removeAvatar();
      setFeedback({ type: 'success', text: 'Profile image removed.' });
      notify('Profile photo removed', 'info');
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Could not remove photo.' });
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback(null);

    const cleanName = form.name.trim();
    const cleanEmail = form.email.trim().toLowerCase();
    const cleanPhone = form.phone.trim();

    if (cleanName.length < 2) {
      setFeedback({ type: 'error', text: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setFeedback({ type: 'error', text: 'Please enter a valid email address.' });
      return;
    }
    if (cleanPhone) {
      const digits = cleanPhone.replace(/\D/g, '');
      if (!PHONE_CHARS_REGEX.test(cleanPhone) || digits.length < 7 || digits.length > 15) {
        setFeedback({ type: 'error', text: 'Enter a valid phone number (7–15 digits).' });
        return;
      }
    }
    if (emailModified && !form.currentPassword) {
      setFeedback({
        type: 'error',
        text: 'Enter your current password to confirm changing your account email address.',
      });
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        ...(emailModified ? { currentPassword: form.currentPassword } : {}),
      });
      setForm((prev) => ({ ...prev, currentPassword: '' }));
      setFeedback({ type: 'success', text: 'Your profile details have been saved.' });
      notify('Profile updated successfully!');
    } catch (err) {
      const msg = err.message || 'Unable to update profile.';
      setFeedback({ type: 'error', text: msg });
      notify(msg, 'info');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">My Profile</h1>
          <p className="text-sm text-slate-400 mt-1">
            View and update your personal details, contact email, phone number, and profile photo.
          </p>
        </div>
        <Link
          to="/account/password"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-sky-300"
        >
          <KeyRound className="w-4 h-4" /> Change Password
        </Link>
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

      {/* Profile Avatar Card */}
      <div className="glass-card rounded-3xl p-6 sm:p-8 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          {user?.avatarUrl ? (
            <img
              src={resolveAssetUrl(user.avatarUrl)}
              alt={user.name}
              className="w-20 h-20 rounded-2xl object-cover border-2 border-[#b4f02e]/60 shrink-0"
            />
          ) : (
            <div className="w-20 h-20 rounded-2xl bg-[#0c1629] border border-white/15 flex items-center justify-center text-sky-400 shrink-0">
              <User className="w-9 h-9" />
            </div>
          )}
          <div className="space-y-1">
            <h2 className="text-base font-bold text-white">Profile Picture</h2>
            <p className="text-xs text-slate-400">
              Supported formats: JPG, PNG, WEBP, or GIF (maximum 3 MB).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleAvatarChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={avatarBusy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Camera className="w-4 h-4" />
            {avatarBusy ? 'Uploading...' : user?.avatarUrl ? 'Change Photo' : 'Upload Photo'}
          </button>
          {user?.avatarUrl && (
            <button
              type="button"
              disabled={avatarBusy}
              onClick={handleRemoveAvatar}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/25 text-xs font-bold text-rose-300 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" /> Remove
            </button>
          )}
        </div>
      </div>

      {/* Personal Information Form */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="glass-card rounded-3xl p-6 sm:p-8 border border-white/10 space-y-5"
      >
        <h2 className="text-base font-bold text-white pb-3 border-b border-white/10">
          Personal & Contact Information
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Full Name <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full bg-[#0c1629] border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Email Address <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full bg-[#0c1629] border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Phone Number
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+1 (555) 234-8910"
                className="w-full bg-[#0c1629] border border-white/10 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          {emailModified && (
            <div className="sm:col-span-2 p-4 rounded-2xl bg-sky-500/10 border border-sky-400/30 space-y-2">
              <label className="block text-xs font-bold text-sky-300">
                Confirm Current Password to Update Email Address *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={form.currentPassword}
                  onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
                  placeholder="Enter your current password to verify identity"
                  className="w-full bg-[#081121] border border-white/15 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>
          )}
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-400">
            Member since {user?.createdAt ? user.createdAt.split(' ')[0] : '2026'} • Manage delivery
            locations in{' '}
            <Link to="/account/addresses" className="text-sky-400 font-semibold hover:underline">
              Saved Addresses
            </Link>
            .
          </p>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving Changes...' : 'Save Profile'}
          </button>
        </div>
      </form>
    </div>
  );
}
