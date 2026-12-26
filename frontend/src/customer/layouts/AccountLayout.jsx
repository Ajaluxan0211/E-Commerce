import React, { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  User,
  Package,
  Heart,
  MapPin,
  Truck,
  KeyRound,
  LogOut,
  Menu,
  X,
  ShieldCheck,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import { resolveAssetUrl } from '../../shared/api/api';

const ACCOUNT_NAV_ITEMS = [
  { to: '/account', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/account/profile', label: 'My Profile', icon: User },
  { to: '/account/orders', label: 'My Orders', icon: Package },
  { to: '/account/wishlist', label: 'My Wishlist', icon: Heart, badgeKey: 'wishlist' },
  { to: '/account/addresses', label: 'Saved Addresses', icon: MapPin },
  { to: '/account/tracking', label: 'Track Orders', icon: Truck },
  { to: '/account/password', label: 'Change Password', icon: KeyRound },
];

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function AccountLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, wishlist, logout, notify } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await logout();
    notify('Signed out safely', 'info');
    navigate('/');
  };

  const activeItem =
    ACCOUNT_NAV_ITEMS.find((it) =>
      it.end ? location.pathname === it.to : location.pathname.startsWith(it.to)
    ) ||
    (location.pathname === '/profile' ? ACCOUNT_NAV_ITEMS[1] : ACCOUNT_NAV_ITEMS[0]);

  const renderNavLinks = (onSelect) => (
    <nav className="space-y-1.5">
      {ACCOUNT_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isProfileAlias =
          location.pathname === '/profile' && item.to === '/account/profile';
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => onSelect?.()}
            className={({ isActive }) => {
              const active = isActive || isProfileAlias;
              return `flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                active
                  ? 'bg-[#b4f02e] text-[#04101d] shadow-[0_6px_20px_rgba(180,240,46,0.22)]'
                  : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
              }`;
            }}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </span>
            {item.badgeKey === 'wishlist' && wishlist.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#04101d]/20 border border-current/20">
                {wishlist.length}
              </span>
            )}
          </NavLink>
        );
      })}

      <div className="pt-3 mt-3 border-t border-white/10">
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs sm:text-sm font-semibold text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </nav>
  );

  return (
    <div className="pt-28 pb-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      {/* Mobile Account Navigation Bar */}
      <div className="lg:hidden mb-6 glass-card rounded-2xl p-4 border border-white/10">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {user?.avatarUrl ? (
              <img
                src={resolveAssetUrl(user.avatarUrl)}
                alt={user.name}
                className="w-10 h-10 rounded-full object-cover border border-[#b4f02e]/50 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-300 font-bold text-xs flex items-center justify-center shrink-0">
                {getInitials(user?.name)}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">{user?.name}</p>
              <p className="text-xs text-sky-300 truncate">{activeItem?.label}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            <span>Account Menu</span>
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="mt-4 pt-4 border-t border-white/10">
            {renderNavLinks(() => setMobileMenuOpen(false))}
          </div>
        )}
      </div>

      {/* Desktop 2-Column Sidebar + Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="hidden lg:block lg:col-span-3 glass-card rounded-3xl p-5 border border-white/10 lg:sticky lg:top-24 space-y-5">
          {/* Customer Identity Header */}
          <div className="flex items-center gap-3.5 pb-4 border-b border-white/10">
            {user?.avatarUrl ? (
              <img
                src={resolveAssetUrl(user.avatarUrl)}
                alt={user.name}
                className="w-12 h-12 rounded-2xl object-cover border border-[#b4f02e]/50 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500/25 to-[#b4f02e]/20 border border-sky-400/40 text-white font-bold text-sm flex items-center justify-center shrink-0">
                {getInitials(user?.name)}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">{user?.name}</p>
              <p className="text-xs text-slate-400 truncate">{user?.email}</p>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300 mt-1">
                <ShieldCheck className="w-3 h-3 text-[#b4f02e]" /> Verified Account
              </span>
            </div>
          </div>

          {renderNavLinks()}
        </aside>

        <section className="lg:col-span-9 min-w-0">
          <Outlet />
        </section>
      </div>
    </div>
  );
}
