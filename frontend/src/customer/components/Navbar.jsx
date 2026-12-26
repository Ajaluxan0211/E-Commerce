import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShoppingBag,
  Heart,
  ArrowRight,
  Menu,
  X,
  User,
  LogOut,
  Truck,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import { resolveAssetUrl } from '../../shared/api/api';

const HOME_SECTIONS = [
  { id: 'home', label: 'Home', path: '/' },
  { id: 'categories', label: 'Categories', hash: 'categories' },
  { id: 'trending', label: 'Trending', hash: 'trending' },
  { id: 'offers', label: 'Deals', hash: 'offers' },
  { id: 'reviews', label: 'Reviews', hash: 'reviews' },
  { id: 'shop', label: 'Shop', path: '/shop' },
];

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    cartCount,
    wishlist,
    wishlistOnly,
    setWishlistOnly,
    storeName,
    user,
    logout,
    notify,
  } = useStore();

  const [activeNav, setActiveNav] = useState('home');
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isHomePage = location.pathname === '/';

  useEffect(() => {
    if (location.pathname.startsWith('/shop') || location.pathname.startsWith('/product')) {
      setActiveNav('shop');
    } else if (!isHomePage) {
      setActiveNav('');
    } else {
      setActiveNav('home');
    }
  }, [location.pathname, isHomePage]);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 24);
      if (!isHomePage) return;

      let current = 'home';
      for (const link of HOME_SECTIONS) {
        if (!link.hash && link.id !== 'home') continue;
        const section = document.getElementById(link.id);
        if (section) {
          const rect = section.getBoundingClientRect();
          if (rect.top <= 180) {
            current = link.id;
          }
        }
      }
      setActiveNav(current);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isHomePage]);

  const handleNavClick = (link) => {
    setMobileOpen(false);

    if (link.path === '/shop') {
      navigate('/shop');
      return;
    }

    if (link.id === 'home') {
      if (isHomePage) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        navigate('/');
      }
      return;
    }

    if (isHomePage) {
      const el = document.getElementById(link.id);
      if (el) {
        setActiveNav(link.id);
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else {
      navigate(`/#${link.id}`);
    }
  };

  const handleSignOut = async () => {
    setMobileOpen(false);
    await logout();
    notify('Signed out successfully', 'info');
    navigate('/');
  };

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled || !isHomePage
          ? 'bg-[#040d1a]/92 backdrop-blur-xl border-b border-white/10 shadow-[0_10px_40px_rgba(0,0,0,0.45)]'
          : 'bg-transparent'
      }`}
    >
      <div
        className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 ${
          scrolled || !isHomePage ? 'py-3.5' : 'py-5'
        }`}
      >
        {/* Brand Wordmark */}
        <Link to="/" className="flex items-center gap-2 group shrink-0">
          <span className="font-display text-2xl font-bold tracking-wider text-white group-hover:text-[#b4f02e] transition-colors">
            {storeName || 'AUREXA'}
          </span>
        </Link>

        {/* Desktop Nav Links (Pure Customer Navigation) */}
        <nav className="hidden lg:flex items-center gap-0.5 bg-white/[0.03] border border-white/[0.06] rounded-full px-1.5 py-1">
          {HOME_SECTIONS.map((link) => {
            const isActive = activeNav === link.id;
            return (
              <button
                key={link.id}
                onClick={() => handleNavClick(link)}
                className={`relative px-4 py-1.5 text-sm font-medium rounded-full transition-colors cursor-pointer ${
                  isActive ? 'text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="navbar-active-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-full bg-gradient-to-r from-[#0a4b78] to-[#0d6aa6] shadow-[0_0_16px_rgba(14,165,233,0.35)] -z-10"
                  />
                )}
                {link.label}
              </button>
            );
          })}
        </nav>

        {/* Right Customer Actions */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          <Link
            to="/track-order"
            title="Track Order"
            className={`hidden md:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-medium transition-colors ${
              location.pathname === '/track-order'
                ? 'border-sky-400/50 bg-sky-500/15 text-white'
                : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.1] text-slate-200'
            }`}
          >
            <Truck className="w-3.5 h-3.5 text-sky-400" />
            <span>Track Order</span>
          </Link>

          <button
            onClick={() => {
              if (user) {
                navigate('/account/wishlist');
              } else {
                setWishlistOnly((prev) => !prev);
                navigate('/shop');
              }
            }}
            title="Saved Wishlist"
            className={`relative p-2.5 rounded-full border transition-colors cursor-pointer ${
              location.pathname === '/account/wishlist' ||
              (wishlistOnly && location.pathname === '/shop')
                ? 'border-rose-400/60 bg-rose-500/20 text-rose-200'
                : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.1] text-slate-200'
            }`}
          >
            <Heart
              className={`w-4 h-4 ${wishlist.length > 0 ? 'fill-rose-500 text-rose-500' : ''}`}
            />
            {wishlist.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center">
                {wishlist.length}
              </span>
            )}
          </button>

          <Link
            to="/cart"
            className={`relative flex items-center gap-1.5 px-3 py-2 rounded-full border transition-colors ${
              location.pathname === '/cart'
                ? 'border-[#b4f02e]/60 bg-[#b4f02e]/15 text-white'
                : 'border-white/15 bg-white/[0.05] hover:bg-white/[0.12] text-slate-100'
            }`}
          >
            <ShoppingBag className="w-4 h-4 text-[#b4f02e]" />
            <span className="hidden sm:inline text-xs font-medium">Cart</span>
            <AnimatePresence mode="popLayout">
              <motion.span
                key={cartCount}
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#b4f02e] text-[#04101d] text-xs font-bold flex items-center justify-center"
              >
                {cartCount}
              </motion.span>
            </AnimatePresence>
          </Link>

          {user ? (
            <div className="hidden sm:flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full border border-sky-400/30 bg-sky-500/10">
              <Link
                to="/account"
                className="flex items-center gap-2 text-xs font-medium text-white hover:text-[#b4f02e] transition-colors pr-1"
              >
                {user.avatarUrl ? (
                  <img
                    src={resolveAssetUrl(user.avatarUrl)}
                    alt={user.name}
                    className="w-5 h-5 rounded-full object-cover border border-[#b4f02e]/60"
                  />
                ) : (
                  <User className="w-3.5 h-3.5 text-sky-300" />
                )}
                <span className="max-w-[95px] truncate">{user.name}</span>
              </Link>
              <button
                onClick={handleSignOut}
                title="Sign out"
                className="p-1.5 rounded-full hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="hidden sm:flex items-center gap-2 pl-4 pr-2 py-1.5 rounded-full border border-white/25 bg-white/[0.04] hover:border-white/50 hover:bg-white/[0.08] text-xs sm:text-sm font-medium text-white transition-all"
            >
              <span>Login or Register</span>
              <span className="w-6 h-6 rounded-full border border-white/30 flex items-center justify-center">
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          )}

          <button
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden p-2 rounded-full border border-white/15 bg-white/5 text-white cursor-pointer"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="lg:hidden overflow-hidden bg-[#061121]/95 backdrop-blur-xl border-b border-white/10"
          >
            <div className="px-4 py-4 space-y-2">
              {HOME_SECTIONS.map((link) => (
                <button
                  key={link.id}
                  onClick={() => handleNavClick(link)}
                  className={`w-full text-left px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    activeNav === link.id
                      ? 'bg-sky-600/30 text-white border border-sky-400/30'
                      : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  {link.label}
                </button>
              ))}

              <div className="grid grid-cols-2 gap-2 pt-2">
                <Link
                  to="/track-order"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-white"
                >
                  <Truck className="w-3.5 h-3.5 text-sky-400" /> Track Order
                </Link>
                {user ? (
                  <>
                    <Link
                      to="/account"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-sky-500/20 border border-sky-400/30 text-xs font-bold text-sky-300"
                    >
                      <User className="w-3.5 h-3.5" /> My Account
                    </Link>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-rose-500/10 border border-rose-400/25 text-xs font-semibold text-rose-300 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Sign Out ({user.name})
                    </button>
                  </>
                ) : (
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#b4f02e] text-[#04101d] text-xs font-bold"
                  >
                    Login <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
