import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Users,
  Search,
  Trash2,
  MessageSquare,
  Send,
  UserCheck,
  UserX,
  Eye,
  X,
  Package,
  MapPin,
  Lock,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  adminFetchUsers,
  adminFetchUserDetail,
  adminUpdateUser,
  adminDeleteUser,
  adminFetchTickets,
  adminReplyTicket,
  resolveAssetUrl,
} from '../../shared/api/api';

export default function Customers() {
  const { user: currentUser, siteSettings, notify } = useStore();
  const currency = siteSettings?.currency_symbol || '$';

  const [users, setUsers] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [replies, setReplies] = useState({});

  const [detailModal, setDetailModal] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [confirmAction, setConfirmAction] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [u, t] = await Promise.all([
        adminFetchUsers({ search: search.trim(), status: statusFilter, role: roleFilter }),
        adminFetchTickets(),
      ]);
      setUsers(Array.isArray(u) ? u : []);
      setTickets(Array.isArray(t) ? t : []);
    } catch (err) {
      notify(err.message || 'Could not load customer accounts', 'info');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, roleFilter, notify]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadData]);

  const openCustomerDetail = async (target) => {
    setLoadingDetail(true);
    setDetailModal({ user: target, addresses: [], orders: [], stats: {} });
    try {
      const res = await adminFetchUserDetail(target.id);
      setDetailModal(res);
    } catch (err) {
      notify(err.message || 'Could not load customer profile', 'info');
    } finally {
      setLoadingDetail(false);
    }
  };

  const executeConfirm = async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    try {
      if (confirmAction.type === 'toggle') {
        const target = confirmAction.user;
        await adminUpdateUser(target.id, { active: !target.active });
        notify(`${target.name} is now ${!target.active ? 'Active' : 'Deactivated'}`);
      } else if (confirmAction.type === 'delete') {
        await adminDeleteUser(confirmAction.user.id);
        notify(`Deleted account ${confirmAction.user.email}`, 'info');
      }
      setConfirmAction(null);
      await loadData();
    } catch (err) {
      notify(err.message || 'Action failed', 'info');
      setConfirmAction(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const resolveTicket = async (t) => {
    try {
      const reply = replies[t.id] !== undefined ? replies[t.id] : t.adminReply;
      await adminReplyTicket(t.id, { status: 'resolved', adminReply: reply });
      notify(`Ticket ${t.ticketNumber} resolved!`);
      loadData();
    } catch (err) {
      notify(err.message, 'info');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Customer Management</h1>
          <p className="text-sm text-slate-400 mt-1">
            Inspect customer profiles and order histories, manage account activation, and respond to
            support tickets.
          </p>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="glass-card rounded-2xl p-4 border border-white/10 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by customer name, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-[#0b1322] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-white focus:outline-none focus:border-sky-500"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-[#0b1322] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
        >
          <option value="all">All Account Statuses</option>
          <option value="active">Active Accounts</option>
          <option value="suspended">Deactivated / Suspended</option>
        </select>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="bg-[#0b1322] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
        >
          <option value="all">All Roles</option>
          <option value="customer">Customers</option>
          <option value="admin">Administrators</option>
        </select>
      </div>

      {/* Customers Table */}
      <div className="glass-card rounded-2xl overflow-hidden border border-white/10">
        <div className="px-5 py-4 border-b border-white/10 flex items-center gap-2">
          <Users className="w-4 h-4 text-[#b4f02e]" />
          <h2 className="text-base font-bold text-white">Registered Accounts ({users.length})</h2>
        </div>

        {loading ? (
          <p className="p-10 text-center text-sm text-slate-400">Loading accounts...</p>
        ) : users.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-400">No matching customer accounts.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400 bg-white/[0.02]">
                  <th className="py-3.5 px-4">Customer</th>
                  <th className="py-3.5 px-4">Contact & Registered</th>
                  <th className="py-3.5 px-4">Role</th>
                  <th className="py-3.5 px-4">Orders & Spend</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {users.map((u) => {
                  const isSelf = Number(u.id) === Number(currentUser?.id);
                  const hasOrders = Number(u.orderCount || 0) > 0;
                  return (
                    <tr key={u.id} className="hover:bg-white/[0.02]">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          {u.avatarUrl ? (
                            <img
                              src={resolveAssetUrl(u.avatarUrl)}
                              alt={u.name}
                              className="w-9 h-9 rounded-full object-cover border border-white/15"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 font-bold text-xs flex items-center justify-center">
                              {u.name?.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <p className="font-bold text-white">{u.name}</p>
                            <p className="text-xs text-slate-400">{u.email}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-xs text-slate-300">
                        <p>{u.phone || 'No phone'}</p>
                        <p className="text-slate-400">Joined {u.createdAt?.slice(0, 10)}</p>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-full ${
                            u.role === 'admin'
                              ? 'bg-[#b4f02e]/20 text-[#b4f02e]'
                              : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <p className="font-bold text-white">
                          {currency}
                          {Number(u.totalSpent || 0).toFixed(2)}
                        </p>
                        <p className="text-xs text-slate-400">{u.orderCount} order(s)</p>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                            u.active
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {u.active ? 'Active' : 'Deactivated'}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openCustomerDetail(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-400/25 text-xs font-semibold cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> Profile
                          </button>

                          {!isSelf ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setConfirmAction({ type: 'toggle', user: u })}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
                              >
                                {u.active ? (
                                  <>
                                    <UserX className="w-3.5 h-3.5 text-amber-300" /> Deactivate
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="w-3.5 h-3.5 text-emerald-300" /> Activate
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                disabled={hasOrders}
                                onClick={() => setConfirmAction({ type: 'delete', user: u })}
                                title={
                                  hasOrders
                                    ? 'Protected: Accounts with order history cannot be deleted'
                                    : 'Delete account'
                                }
                                className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                              >
                                {hasOrders ? (
                                  <Lock className="w-3.5 h-3.5" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] text-slate-500 px-2">Current Admin</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Support Inquiries */}
      <div className="glass-card rounded-2xl p-6 space-y-4 border border-white/10">
        <h2 className="text-base font-bold text-white flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-sky-400" />
          Customer Support Tickets ({tickets.length})
        </h2>

        {tickets.length === 0 ? (
          <p className="text-sm text-slate-400 py-6 text-center">No support inquiries submitted.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {tickets.map((t) => (
              <div
                key={t.id}
                className="p-4 rounded-2xl bg-[#0b1426] border border-white/10 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-bold text-sky-300">
                      {t.ticketNumber}
                    </span>
                    <span className="text-xs font-bold text-white ml-2">{t.name}</span>
                    <span className="text-xs text-slate-400 ml-1">({t.email})</span>
                  </div>
                  <span
                    className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                      t.status === 'resolved'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {t.status}
                  </span>
                </div>
                <p className="text-xs text-slate-200 bg-black/25 p-3 rounded-xl">“{t.message}”</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Admin reply..."
                    value={replies[t.id] !== undefined ? replies[t.id] : t.adminReply || ''}
                    onChange={(e) => setReplies((prev) => ({ ...prev, [t.id]: e.target.value }))}
                    className="flex-1 bg-[#060d1b] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => resolveTicket(t)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#b4f02e] text-[#04101d] text-xs font-bold cursor-pointer"
                  >
                    <Send className="w-3 h-3" /> Resolve
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Customer Profile & Order History Modal */}
      <AnimatePresence>
        {detailModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDetailModal(null)}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-[#091224] border border-white/15 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-white/10">
                <div>
                  <h3 className="text-xl font-bold text-white">{detailModal.user?.name}</h3>
                  <p className="text-xs text-slate-400">
                    {detailModal.user?.email} • {detailModal.user?.phone || 'No phone'} • Joined{' '}
                    {detailModal.user?.createdAt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailModal(null)}
                  className="p-2 rounded-full hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {loadingDetail ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  Loading customer profile & orders...
                </p>
              ) : (
                <>
                  {/* Saved Addresses */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" /> Saved Addresses (
                      {detailModal.addresses?.length || 0})
                    </h4>
                    {(detailModal.addresses || []).length === 0 ? (
                      <p className="text-xs text-slate-400">
                        {detailModal.user?.address
                          ? `${detailModal.user.address}, ${detailModal.user.city}`
                          : 'No saved shipping addresses recorded.'}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        {detailModal.addresses.map((a) => (
                          <div
                            key={a.id}
                            className="p-3 rounded-xl bg-[#0d182e] border border-white/10 space-y-0.5"
                          >
                            <p className="font-bold text-white">
                              {a.label} {a.isDefault ? '• Default' : ''}
                            </p>
                            <p className="text-slate-300">
                              {a.addressLine1}, {a.city}, {a.district} {a.postalCode}
                            </p>
                            <p className="text-slate-400">{a.country}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Customer Order History */}
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#b4f02e] flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5" /> Order History (
                      {detailModal.orders?.length || 0}) • Total Spend: {currency}
                      {Number(detailModal.stats?.totalSpent || 0).toFixed(2)}
                    </h4>
                    {(detailModal.orders || []).length === 0 ? (
                      <p className="text-xs text-slate-400 py-4">
                        This customer has not placed any orders yet.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {detailModal.orders.map((ord) => (
                          <div
                            key={ord.id}
                            className="p-3 rounded-xl bg-[#0d182e] border border-white/10 flex items-center justify-between gap-3 text-xs"
                          >
                            <div>
                              <span className="font-mono font-bold text-sky-300">
                                {ord.orderNumber}
                              </span>
                              <span className="text-slate-400 ml-2">
                                {ord.createdAt} • {ord.items?.length || 0} item(s)
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="font-bold text-white">
                                {currency}
                                {Number(ord.total).toFixed(2)}
                              </span>
                              <span className="ml-2 uppercase text-[10px] font-bold text-emerald-300">
                                {ord.status.replace(/_/g, ' ')}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'delete'
            ? `Delete account "${confirmAction?.user?.email}"?`
            : confirmAction?.user?.active
              ? `Deactivate "${confirmAction?.user?.name}"?`
              : `Reactivate "${confirmAction?.user?.name}"?`
        }
        description={
          confirmAction?.type === 'delete'
            ? 'This unused account has zero historical orders and will be permanently removed.'
            : confirmAction?.user?.active
              ? 'Deactivating this account immediately revokes active sessions and blocks sign-in while preserving all historical orders.'
              : 'Reactivating this account restores normal customer sign-in and shopping access.'
        }
        confirmLabel={
          confirmAction?.type === 'delete'
            ? 'Delete Account'
            : confirmAction?.user?.active
              ? 'Deactivate Account'
              : 'Activate Account'
        }
        variant={
          confirmAction?.type === 'delete' || confirmAction?.user?.active ? 'danger' : 'primary'
        }
        busy={confirmBusy}
        onCancel={() => setConfirmAction(null)}
        onConfirm={executeConfirm}
      />
    </div>
  );
}
