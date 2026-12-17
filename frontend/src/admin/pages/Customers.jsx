import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users,
  Search,
  Trash2,
  MessageSquare,
  Send,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  adminFetchUsers,
  adminUpdateUser,
  adminDeleteUser,
  adminFetchTickets,
  adminReplyTicket,
} from '../../services/api';

export default function Customers() {
  const { user: currentUser, notify } = useStore();
  const [users, setUsers] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [search, setSearch] = useState('');
  const [replies, setReplies] = useState({});

  const loadData = useCallback(async () => {
    try {
      const [u, t] = await Promise.all([adminFetchUsers(), adminFetchTickets()]);
      setUsers(u);
      setTickets(t);
    } catch (err) {
      notify(err.message || 'Could not load customer accounts', 'info');
    }
  }, [notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    );
  }, [users, search]);

  const toggleActive = async (target) => {
    try {
      await adminUpdateUser(target.id, { active: !target.active });
      notify(`${target.name} is now ${!target.active ? 'Active' : 'Suspended'}`);
      loadData();
    } catch (err) {
      notify(err.message, 'info');
    }
  };

  const removeUser = async (target) => {
    if (!window.confirm(`Delete account "${target.email}"?`)) return;
    try {
      await adminDeleteUser(target.id);
      notify(`Deleted account ${target.email}`, 'info');
      loadData();
    } catch (err) {
      notify(err.message, 'info');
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
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            Customer Accounts & Support
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage registered customer profiles, account access, and support inquiries.
          </p>
        </div>

        <div className="relative min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search customers..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-[#0b1322] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
          />
        </div>
      </div>

      {/* Accounts Table */}
      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex items-center gap-2">
          <Users className="w-4 h-4 text-[#b4f02e]" />
          <h2 className="text-base font-bold text-white">
            Registered Accounts ({filteredUsers.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400 bg-white/[0.02]">
                <th className="py-3.5 px-4">User</th>
                <th className="py-3.5 px-4">Contact & City</th>
                <th className="py-3.5 px-4">Role</th>
                <th className="py-3.5 px-4">Orders & Spend</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-sm">
              {filteredUsers.map((u) => {
                const isSelf = u.id === currentUser?.id;
                return (
                  <tr key={u.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-white">{u.name}</p>
                      <p className="text-xs text-slate-400">{u.email}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-300">
                      <p>{u.phone || '—'}</p>
                      <p className="text-slate-400">{u.city || '—'}</p>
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
                      <p className="font-bold text-white">${u.totalSpent.toFixed(2)}</p>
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
                        {u.active ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {!isSelf && (
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => toggleActive(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
                          >
                            {u.active ? (
                              <>
                                <UserX className="w-3.5 h-3.5 text-amber-300" /> Suspend
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3.5 h-3.5 text-emerald-300" /> Activate
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => removeUser(u)}
                            className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                            title="Delete user"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Support Inquiries */}
      <div className="glass-card rounded-2xl p-6 space-y-4">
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
    </div>
  );
}
