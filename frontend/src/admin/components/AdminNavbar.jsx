import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu, RefreshCw, LogOut, ShieldCheck } from 'lucide-react';
import { useStore } from '../../context/StoreContext';

export default function AdminNavbar({ onToggleSidebar }) {
  const navigate = useNavigate();
  const { user, logout, backendConnected, refreshProducts, notify } = useStore();

  const handleLogout = async () => {
    await logout();
    notify('Signed out of Admin Portal', 'info');
    navigate('/admin/login');
  };

  return (
    <header className="sticky top-0 z-30 bg-[#050c1a]/90 backdrop-blur-xl border-b border-white/10 px-4 sm:px-8 py-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleSidebar}
          className="lg:hidden p-2 rounded-xl bg-white/5 border border-white/10 text-white cursor-pointer"
          aria-label="Open sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border ${
              backendConnected
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-400/30'
                : 'bg-amber-500/10 text-amber-300 border-amber-400/30'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                backendConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              }`}
            />
            {backendConnected ? 'SQLite DB Live' : 'Offline Mode'}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={() => {
            refreshProducts();
            notify('Synced catalog & database state', 'info');
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Sync
        </button>

        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-sky-500/10 border border-sky-400/25 text-xs">
          <ShieldCheck className="w-3.5 h-3.5 text-[#b4f02e]" />
          <span className="font-semibold text-white">{user?.name || 'Administrator'}</span>
        </div>

        <button
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/25 text-xs font-bold text-rose-300 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" /> Logout
        </button>
      </div>
    </header>
  );
}
