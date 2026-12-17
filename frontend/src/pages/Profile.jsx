import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { User, Package, Save, Truck, LogOut } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { fetchMyOrders, resolveAssetUrl } from '../services/api';

export default function Profile() {
  const navigate = useNavigate();
  const { user, loadingAuth, updateProfile, logout, notify } = useStore();

  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    address: user?.address || '',
    city: user?.city || '',
    newPassword: '',
  });
  const [saving, setSaving] = useState(false);
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name || '',
        phone: user.phone || '',
        address: user.address || '',
        city: user.city || '',
        newPassword: '',
      });
      fetchMyOrders()
        .then((res) => setOrders(res || []))
        .catch(() => setOrders([]))
        .finally(() => setLoadingOrders(false));
    }
  }, [user]);

  if (!loadingAuth && !user) {
    return <Navigate to="/login" state={{ from: '/profile' }} replace />;
  }

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile(form);
      setForm((prev) => ({ ...prev, newPassword: '' }));
      notify('Profile updated successfully!');
    } catch (err) {
      notify(err.message || 'Could not update profile', 'info');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pt-28 pb-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-sky-400">
            Customer Portal
          </span>
          <h1 className="font-serif-editorial text-3xl sm:text-4xl font-bold text-white mt-1">
            My Account & Orders
          </h1>
        </div>
        <button
          onClick={() => {
            logout();
            notify('Signed out', 'info');
            navigate('/');
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-rose-500/15 text-slate-300 hover:text-rose-300 border border-white/10 text-xs font-bold cursor-pointer"
        >
          <LogOut className="w-4 h-4" /> Sign Out
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Profile Settings Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 glass-card rounded-3xl p-6 sm:p-8 space-y-4"
        >
          <div className="flex items-center gap-2.5 pb-2 border-b border-white/10">
            <User className="w-5 h-5 text-[#b4f02e]" />
            <div>
              <h2 className="text-base font-bold text-white">Profile & Default Shipping</h2>
              <p className="text-xs text-slate-400">{user?.email}</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">Phone Number</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="+1 (555) 234-8910"
              className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">
              Default Street Address
            </label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="742 Evergreen Audio Blvd"
              className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">
              City & Postal Code
            </label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              placeholder="San Francisco, CA 94107"
              className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">
              Change Password (leave blank to keep current)
            </label>
            <input
              type="password"
              minLength={6}
              value={form.newPassword}
              onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
              placeholder="New password (min 6 chars)"
              className="w-full bg-[#0c1629] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving Profile...' : 'Save Profile Changes'}
          </button>
        </form>

        {/* Right Order & Payment History */}
        <div className="lg:col-span-7 glass-card rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Package className="w-5 h-5 text-sky-400" />
              Order & Payment History ({orders.length})
            </h2>
            <Link
              to="/shop"
              className="text-xs font-semibold text-[#b4f02e] hover:underline"
            >
              + New Order
            </Link>
          </div>

          {loadingOrders ? (
            <p className="text-sm text-slate-400 py-8 text-center">Loading your orders...</p>
          ) : orders.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm text-slate-400">You haven't placed any orders yet.</p>
              <Link
                to="/shop"
                className="inline-block px-5 py-2.5 rounded-xl bg-sky-500 text-white text-xs font-bold"
              >
                Browse Products
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="p-4 rounded-2xl bg-[#0b1528] border border-white/10 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                    <div>
                      <span className="font-mono font-bold text-sm text-white">
                        {order.orderNumber}
                      </span>
                      <span className="text-xs text-slate-400 ml-2">• {order.createdAt}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300">
                        {order.status.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">
                        {order.paymentStatus}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={resolveAssetUrl(item.image)}
                            alt={item.name}
                            className="w-9 h-9 rounded-lg object-cover"
                          />
                          <span className="text-slate-200 font-medium">
                            {item.name} × {item.quantity}
                          </span>
                        </div>
                        <span className="text-slate-300">
                          ${(item.price * item.quantity).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                    <span className="text-sm font-bold text-white">
                      Total: ${order.total.toFixed(2)}
                    </span>
                    <Link
                      to={`/track-order?order=${order.orderNumber}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold text-sky-300"
                    >
                      <Truck className="w-3.5 h-3.5" /> Track Delivery
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
