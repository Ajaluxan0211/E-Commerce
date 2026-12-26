import React, { useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  FolderTree,
  Truck,
  Users,
  Boxes,
  TicketPercent,
  MessageSquareQuote,
  BarChart3,
  Settings,
  LogOut,
  ExternalLink,
  X,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';

export const ADMIN_NAV_ITEMS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/products', label: 'Products', icon: Package },
  { to: '/admin/categories', label: 'Categories', icon: FolderTree },
  { to: '/admin/orders', label: 'Orders', icon: Truck, badgeKey: 'pendingOrders' },
  { to: '/admin/customers', label: 'Customers', icon: Users, badgeKey: 'openTickets' },
  { to: '/admin/inventory', label: 'Inventory', icon: Boxes, badgeKey: 'stockAlerts' },
  { to: '/admin/coupons', label: 'Coupons', icon: TicketPercent },
  { to: '/admin/reviews', label: 'Reviews', icon: MessageSquareQuote, badgeKey: 'totalReviews' },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
  { to: '/admin/settings', label: 'Store Settings', icon: Settings },
];

export default function Sidebar({ mobileOpen, setMobileOpen, badges = {} }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { storeName, logout, notify } = useStore();

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen?.(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, setMobileOpen]);

  const handleLogout = async () => {
    setMobileOpen?.(false);
    await logout();
    notify('Signed out of Admin Dashboard', 'info');
    navigate('/admin/login');
  };

  const navContent = (
    <div className="h-full flex flex-col justify-between p-5 bg-[#060e1d] border-r border-white/10 overflow-y-auto">
      <div className="space-y-6">
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-2 pb-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-display text-xl font-bold tracking-wider text-white truncate">
              {storeName || 'AUREXA'}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-[#b4f02e] text-[#04101d] shrink-0">
              Admin
            </span>
          </div>
          {mobileOpen && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation drawer"
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* 10-Section Primary Admin Navigation */}
        <div className="space-y-1.5">
          <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Store Management
          </p>
          <nav aria-label="Admin Sidebar Navigation" className="space-y-1">
            {ADMIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const badgeVal = item.badgeKey ? Number(badges[item.badgeKey] || 0) : 0;
              const isOverviewAlias =
                item.to === '/admin' && location.pathname === '/admin/dashboard';

              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen?.(false)}
                  className={({ isActive }) => {
                    const active = isActive || isOverviewAlias;
                    return `flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                      active
                        ? 'bg-[#b4f02e] text-[#04101d] shadow-[0_6px_18px_rgba(180,240,46,0.22)]'
                        : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                    }`;
                  }}
                >
                  {({ isActive }) => {
                    const active = isActive || isOverviewAlias;
                    return (
                      <>
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {badgeVal > 0 && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              active
                                ? 'bg-[#04101d]/20 text-[#04101d]'
                                : item.badgeKey === 'stockAlerts' || item.badgeKey === 'pendingOrders'
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                                  : 'bg-sky-500/20 text-sky-300 border border-sky-400/25'
                            }`}
                          >
                            {badgeVal}
                          </span>
                        )}
                      </>
                    );
                  }}
                </NavLink>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Bottom Storefront Link & Logout */}
      <div className="pt-4 mt-4 border-t border-white/10 space-y-2.5">
        <a
          href="/"
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-semibold text-sky-300 transition-colors"
        >
          <span>Open Customer Store</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/25 text-xs font-bold text-rose-300 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          />
          <div className="relative z-10 w-64 h-full shadow-2xl">{navContent}</div>
        </div>
      )}
    </>
  );
}
