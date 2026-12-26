import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  RefreshCw,
  LogOut,
  ShieldCheck,
  Bell,
  ChevronDown,
  Settings,
  LayoutDashboard,
  ExternalLink,
  CheckCheck,
  AlertTriangle,
  PackageX,
  Clock,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  KeyRound,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import { resolveAssetUrl } from '../../shared/api/api';
import { ADMIN_NAV_ITEMS } from './Sidebar';

function getAdminInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getSeverityMeta(severity) {
  if (severity === 'critical') {
    return {
      icon: PackageX,
      cls: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
    };
  }
  if (severity === 'warning') {
    return {
      icon: Clock,
      cls: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
    };
  }
  return {
    icon: MessageSquare,
    cls: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  };
}

export default function AdminNavbar({
  onToggleSidebar,
  notifications = [],
  unreadCount = 0,
  loadingNotifications = false,
  notificationsError = '',
  onRefreshNotifications,
  onMarkAsRead,
  onMarkAllRead,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    logout,
    backendConnected,
    refreshProducts,
    refreshSettings,
    notify,
  } = useStore();

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const notifRef = useRef(null);
  const profileRef = useRef(null);

  const currentSection = useMemo(() => {
    if (location.pathname === '/admin' || location.pathname === '/admin/dashboard') {
      return 'Overview';
    }
    const found = ADMIN_NAV_ITEMS.find(
      (item) => item.to !== '/admin' && location.pathname.startsWith(item.to)
    );
    return found?.label || 'Dashboard';
  }, [location.pathname]);

  // Close popovers on outside click or Escape key
  useEffect(() => {
    const handlePointerDown = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const handleSyncAll = async () => {
    setSyncing(true);
    try {
      await Promise.all([
        refreshProducts?.(),
        refreshSettings?.(),
        onRefreshNotifications?.(),
      ]);
      notify('Synchronized catalog, settings, and live store alerts', 'info');
    } finally {
      setSyncing(false);
    }
  };

  const handleLogout = async (revokeAll = false) => {
    setProfileOpen(false);
    await logout(revokeAll ? { revokeAll: true } : {});
    notify(
      revokeAll
        ? 'Signed out across all administrator sessions'
        : 'Signed out of Admin Portal',
      'info'
    );
    navigate('/admin/login');
  };

  const handleNotificationSelect = (item) => {
    onMarkAsRead?.(item.id);
    setNotifOpen(false);
    if (item.to) {
      navigate(item.to);
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-[#050c1a]/92 backdrop-blur-xl border-b border-white/10 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
      {/* Left: Mobile Drawer Trigger + Section Breadcrumb + Live DB Pill */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="lg:hidden p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white cursor-pointer shrink-0"
          aria-label="Open admin sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Admin</span>
            <span>/</span>
            <span className="text-sky-400 truncate">{currentSection}</span>
          </div>
        </div>

        <span
          className={`hidden sm:inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border shrink-0 ${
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

      {/* Right: Sync + Notifications Area + Admin Profile Menu */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          disabled={syncing}
          onClick={handleSyncAll}
          title="Synchronize catalog & alerts"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${syncing ? 'animate-spin' : ''}`} />
          <span className="hidden md:inline">{syncing ? 'Syncing...' : 'Sync'}</span>
        </button>

        {/* Notifications Area */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-label="Store notifications"
            aria-expanded={notifOpen}
            className={`relative p-2.5 rounded-xl border transition-colors cursor-pointer ${
              notifOpen
                ? 'bg-sky-500/20 border-sky-400/50 text-white'
                : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/10 text-slate-200'
            }`}
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#b4f02e] text-[#04101d] text-[10px] font-bold flex items-center justify-center shadow">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2.5 w-80 sm:w-96 rounded-2xl bg-[#081225] border border-white/15 shadow-2xl overflow-hidden z-50">
              <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 bg-[#0a162d]">
                <div>
                  <p className="text-xs font-bold text-white">Store Operations Alerts</p>
                  <p className="text-[11px] text-slate-400">
                    Live orders, inventory & support status
                  </p>
                </div>
                {notifications.length > 0 && unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-400 hover:text-[#b4f02e] cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-white/5">
                {loadingNotifications ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    Checking live store alerts...
                  </div>
                ) : notificationsError ? (
                  <div className="p-5 text-center space-y-2.5 text-xs">
                    <AlertCircle className="w-6 h-6 text-rose-400 mx-auto" />
                    <p className="text-rose-200">{notificationsError}</p>
                    <button
                      type="button"
                      onClick={() => onRefreshNotifications?.()}
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-bold cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="p-7 text-center space-y-2">
                    <CheckCircle2 className="w-7 h-7 text-[#b4f02e] mx-auto" />
                    <p className="text-xs font-bold text-white">All Caught Up</p>
                    <p className="text-[11px] text-slate-400">
                      No pending order verifications, stock shortages, or open support tickets.
                    </p>
                  </div>
                ) : (
                  notifications.map((item) => {
                    const meta = getSeverityMeta(item.severity);
                    const Icon = meta.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNotificationSelect(item)}
                        className={`w-full text-left p-3.5 hover:bg-white/[0.04] transition-colors flex items-start gap-3 cursor-pointer ${
                          item.unread ? 'bg-sky-500/[0.04]' : 'opacity-75'
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${meta.cls}`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                              {item.category}
                            </span>
                            {item.unread && (
                              <span className="w-2 h-2 rounded-full bg-[#b4f02e] shrink-0" />
                            )}
                          </div>
                          <p className="text-xs font-bold text-white leading-snug">{item.title}</p>
                          <p className="text-[11px] text-slate-400 leading-snug">
                            {item.description}
                          </p>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="px-4 py-2.5 border-t border-white/10 bg-[#060f20] flex items-center justify-between text-[11px]">
                <Link
                  to="/admin/orders"
                  onClick={() => setNotifOpen(false)}
                  className="font-semibold text-sky-400 hover:text-white"
                >
                  Orders Queue →
                </Link>
                <Link
                  to="/admin/inventory"
                  onClick={() => setNotifOpen(false)}
                  className="font-semibold text-slate-300 hover:text-[#b4f02e]"
                >
                  Inventory Alerts →
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Admin Profile Menu */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            aria-label="Administrator profile menu"
            aria-expanded={profileOpen}
            className={`flex items-center gap-2.5 pl-2 pr-2.5 py-1.5 rounded-xl border transition-colors cursor-pointer ${
              profileOpen
                ? 'bg-sky-500/20 border-sky-400/50 text-white'
                : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/10 text-slate-200'
            }`}
          >
            {user?.avatarUrl ? (
              <img
                src={resolveAssetUrl(user.avatarUrl)}
                alt={user.name}
                className="w-7 h-7 rounded-lg object-cover border border-[#b4f02e]/60 shrink-0"
              />
            ) : (
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-500/30 to-[#b4f02e]/25 border border-sky-400/40 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                {getAdminInitials(user?.name)}
              </div>
            )}

            <div className="hidden sm:block text-left min-w-0">
              <p className="text-xs font-bold text-white leading-tight truncate max-w-[125px]">
                {user?.name || 'Administrator'}
              </p>
              <p className="text-[10px] font-semibold text-[#b4f02e] leading-tight">
                Admin Access
              </p>
            </div>

            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                profileOpen ? 'rotate-180 text-white' : ''
              }`}
            />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2.5 w-64 rounded-2xl bg-[#081225] border border-white/15 shadow-2xl overflow-hidden z-50">
              <div className="p-4 border-b border-white/10 bg-[#0a162d] space-y-1">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#b4f02e] shrink-0" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#b4f02e]">
                    Verified Administrator
                  </span>
                </div>
                <p className="text-sm font-bold text-white truncate">
                  {user?.name || 'Administrator'}
                </p>
                <p className="text-xs text-slate-400 truncate">{user?.email}</p>
              </div>

              <div className="p-1.5 space-y-0.5 text-xs">
                <Link
                  to="/admin"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-200 hover:bg-white/[0.06] hover:text-white font-medium"
                >
                  <LayoutDashboard className="w-4 h-4 text-sky-400" />
                  <span>Dashboard Overview</span>
                </Link>
                <Link
                  to="/admin/settings"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-200 hover:bg-white/[0.06] hover:text-white font-medium"
                >
                  <Settings className="w-4 h-4 text-sky-400" />
                  <span>Store Settings</span>
                </Link>
                <Link
                  to="/admin/settings#security"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-200 hover:bg-white/[0.06] hover:text-white font-medium"
                >
                  <KeyRound className="w-4 h-4 text-[#b4f02e]" />
                  <span>Change Password</span>
                </Link>
                <a
                  href="/"
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center justify-between px-3 py-2 rounded-xl text-slate-200 hover:bg-white/[0.06] hover:text-white font-medium"
                >
                  <span className="flex items-center gap-2.5">
                    <ExternalLink className="w-4 h-4 text-[#b4f02e]" />
                    <span>View Storefront</span>
                  </span>
                </a>
              </div>

              <div className="p-1.5 border-t border-white/10 space-y-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => handleLogout(true)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-slate-300 hover:bg-white/[0.06] hover:text-white font-medium cursor-pointer"
                >
                  <KeyRound className="w-4 h-4 text-amber-300" />
                  <span>Revoke All Sessions</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLogout(false)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 font-bold cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
