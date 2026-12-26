import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Compass,
  ShieldCheck,
  Truck,
  Sparkles,
  ShoppingBag,
  Star,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import { resolveAssetUrl } from '../../shared/api/api';

const HERO_SPOTLIGHTS = [
  {
    id: 'photography',
    category: 'Photography',
    title: 'Mirrorless Camera & Dual Lenses',
    price: 899,
    originalPrice: 1199,
    discount: '25% OFF',
    image: '/images/camera.jpg',
    accent: '#38bdf8',
    productId: 1,
  },
  {
    id: 'electronics',
    category: 'Electronics',
    title: 'Premium AMOLED Smart Watch',
    price: 299,
    originalPrice: 399,
    discount: '25% OFF',
    image: '/images/smartwatch.jpg',
    accent: '#b4f02e',
    productId: 2,
  },
  {
    id: 'beauty',
    category: 'Beauty',
    title: 'Cold-Pressed Organic Skincare Set',
    price: 69,
    originalPrice: 119,
    discount: '42% OFF',
    image: '/images/skincare.svg',
    accent: '#34d399',
    productId: 3,
  },
  {
    id: 'sports',
    category: 'Sports & Fashion',
    title: 'Aero Carbon Runner Sneakers',
    price: 149,
    originalPrice: 219,
    discount: '32% OFF',
    image: '/images/sneakers.svg',
    accent: '#f43f5e',
    productId: 5,
  },
];

export default function Hero() {
  const navigate = useNavigate();
  const { products, addToCart } = useStore();
  const [activeIdx, setActiveIdx] = useState(0);

  const activeItem = HERO_SPOTLIGHTS[activeIdx];

  const scrollToCategories = () => {
    const el = document.getElementById('categories');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      navigate('/shop');
    }
  };

  const handleQuickAddSpotlight = (spot) => {
    const found = products.find((p) => p.id === spot.productId) || {
      id: spot.productId,
      name: spot.title,
      category: spot.category,
      brand: 'Aurexa',
      price: spot.price,
      originalPrice: spot.originalPrice,
      image: spot.image,
      colors: ['#1e293b'],
    };
    addToCart(found, 1);
  };

  return (
    <section
      id="home"
      className="relative min-h-[92vh] hero-studio-bg overflow-hidden pt-28 pb-16 flex items-center"
    >
      {/* Ambient Cyan & Neon Green Glow Auras */}
      <div className="pointer-events-none absolute -top-20 right-[6%] w-[520px] h-[520px] rounded-full bg-sky-500/15 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 left-[10%] w-[420px] h-[420px] rounded-full bg-[#b4f02e]/10 blur-3xl" />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Multi-Category Editorial Copy */}
          <div className="lg:col-span-6 space-y-6">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sky-500/10 border border-sky-400/25 text-xs font-semibold text-sky-300"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#b4f02e]" />
              <span>AUREXA Multi-Category Destination • Up to 44% Off</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.08 }}
              className="font-serif-editorial text-4xl sm:text-6xl lg:text-[4.15rem] leading-[1.06] font-bold tracking-tight text-white"
            >
              Everything You Love,{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 via-cyan-300 to-[#b4f02e]">
                All in One Place.
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.16 }}
              className="text-slate-300/95 text-base sm:text-lg leading-relaxed max-w-xl"
            >
              Discover quality products across electronics, fashion, beauty, lifestyle and more.
            </motion.p>

            {/* Primary & Secondary CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.24 }}
              className="flex flex-wrap items-center gap-4 pt-1"
            >
              <motion.button
                whileHover={{ scale: 1.03, boxShadow: '0 0 28px rgba(180, 240, 46, 0.45)' }}
                whileTap={{ scale: 0.97 }}
                onClick={() => navigate('/shop')}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-[#b4f02e] text-[#04101d] font-bold text-sm tracking-wide shadow-[0_8px_24px_rgba(180,240,46,0.28)] cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Shop Now</span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={scrollToCategories}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full border border-sky-400/35 bg-sky-500/10 hover:bg-sky-500/20 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                <Compass className="w-4 h-4 text-sky-300" />
                <span>Explore Categories</span>
              </motion.button>
            </motion.div>

            {/* Storewide Trust Highlights */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.35 }}
              className="grid grid-cols-3 gap-3 pt-4 max-w-lg border-t border-white/10"
            >
              <div>
                <p className="text-xl sm:text-2xl font-bold text-white">7+</p>
                <p className="text-xs text-slate-400">Curated Categories</p>
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-bold text-[#b4f02e]">4.9 ★</p>
                <p className="text-xs text-slate-400">Verified Shoppers</p>
              </div>
              <div>
                <p className="text-xl sm:text-2xl font-bold text-sky-300">24/7</p>
                <p className="text-xs text-slate-400 flex items-center gap-1">
                  <Truck className="w-3.5 h-3.5 inline" /> Fast Dispatch
                </p>
              </div>
            </motion.div>
          </div>

          {/* Right Multi-Category Interactive Bento Showcase */}
          <div className="lg:col-span-6 space-y-4">
            {/* Featured Active Multi-Category Spotlight Card */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass-panel rounded-3xl p-5 sm:p-6 border border-white/15 relative overflow-hidden"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
                <div
                  onClick={() => navigate(`/product/${activeItem.productId}`)}
                  className="sm:col-span-6 h-56 sm:h-64 rounded-2xl bg-[#071526] border border-white/10 overflow-hidden flex items-center justify-center cursor-pointer group"
                >
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={activeItem.id}
                      src={resolveAssetUrl(activeItem.image)}
                      alt={activeItem.title}
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ duration: 0.3 }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </AnimatePresence>
                </div>

                <div className="sm:col-span-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/25">
                      {activeItem.category}
                    </span>
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#b4f02e] text-[#04101d]">
                      {activeItem.discount}
                    </span>
                  </div>

                  <h3
                    onClick={() => navigate(`/product/${activeItem.productId}`)}
                    className="text-xl font-bold text-white hover:text-sky-300 transition-colors cursor-pointer leading-snug"
                  >
                    {activeItem.title}
                  </h3>

                  <div className="flex items-center gap-1 text-amber-400 text-xs">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className="w-3.5 h-3.5 fill-amber-400" />
                    ))}
                    <span className="text-slate-300 font-semibold ml-1">4.9 Top Pick</span>
                  </div>

                  <div className="flex items-baseline gap-2.5 pt-1">
                    <span className="text-2xl font-bold text-white">${activeItem.price}</span>
                    <span className="text-sm text-slate-400 line-through">
                      ${activeItem.originalPrice}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 pt-2">
                    <button
                      onClick={() => handleQuickAddSpotlight(activeItem)}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-[#0ea5e9] hover:bg-[#0284c7] text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      Add to Cart
                    </button>
                    <button
                      onClick={() => navigate(`/product/${activeItem.productId}`)}
                      className="py-2.5 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold cursor-pointer"
                    >
                      Details
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* 4 Multi-Category Selector Tiles (Photography, Electronics, Beauty, Sports/Fashion) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {HERO_SPOTLIGHTS.map((item, idx) => {
                const selected = idx === activeIdx;
                return (
                  <motion.button
                    key={item.id}
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setActiveIdx(idx)}
                    className={`p-2.5 rounded-2xl text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      selected
                        ? 'bg-white/15 ring-2 ring-[#b4f02e] shadow-[0_0_20px_rgba(180,240,46,0.22)]'
                        : 'glass-card hover:bg-white/[0.08]'
                    }`}
                  >
                    <img
                      src={resolveAssetUrl(item.image)}
                      alt={item.category}
                      className="w-11 h-11 rounded-xl object-cover shrink-0 bg-[#081325]"
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-white truncate">{item.category}</p>
                      <p className="text-[10px] font-semibold text-[#b4f02e]">{item.discount}</p>
                    </div>
                  </motion.button>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2 text-xs text-slate-400 px-1">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>100% Authentic Brands • Encrypted Payments • Tracked Shipping</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
