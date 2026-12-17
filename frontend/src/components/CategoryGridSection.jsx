import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Cpu,
  ShoppingBag,
  Sparkles,
  Activity,
  Home,
  Camera,
  Watch,
  ArrowUpRight,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';

const CATEGORY_VISUALS = [
  {
    name: 'Electronics',
    subtitle: 'Smartwatches, wireless audio & home cinema',
    icon: Cpu,
    image: '/images/smartwatch.jpg',
    accent: 'from-sky-500/25 to-cyan-500/5 border-sky-400/30 text-sky-300',
  },
  {
    name: 'Fashion',
    subtitle: 'Urban commuter packs & modern essentials',
    icon: ShoppingBag,
    image: '/images/backpack.svg',
    accent: 'from-indigo-500/25 to-slate-500/5 border-indigo-400/30 text-indigo-300',
  },
  {
    name: 'Beauty',
    subtitle: 'Organic skincare sets & vitamin serums',
    icon: Sparkles,
    image: '/images/skincare.svg',
    accent: 'from-emerald-500/25 to-teal-500/5 border-emerald-400/30 text-emerald-300',
  },
  {
    name: 'Sports',
    subtitle: 'Performance running footwear & fitness gear',
    icon: Activity,
    image: '/images/sneakers.svg',
    accent: 'from-rose-500/25 to-orange-500/5 border-rose-400/30 text-rose-300',
  },
  {
    name: 'Home & Living',
    subtitle: 'Smart ambient lighting & Nordic diffusers',
    icon: Home,
    image: '/images/smartlamp.svg',
    accent: 'from-amber-500/25 to-yellow-500/5 border-amber-400/30 text-amber-300',
  },
  {
    name: 'Photography',
    subtitle: 'Mirrorless cameras, lenses & 4K gimbals',
    icon: Camera,
    image: '/images/camera.jpg',
    accent: 'from-cyan-500/25 to-sky-500/5 border-cyan-400/30 text-cyan-300',
  },
  {
    name: 'Accessories',
    subtitle: 'MagSafe titanium docks & polarized eyewear',
    icon: Watch,
    image: '/images/sunglasses.svg',
    accent: 'from-[#b4f02e]/20 to-emerald-500/5 border-[#b4f02e]/35 text-[#b4f02e]',
  },
];

export default function CategoryGridSection() {
  const navigate = useNavigate();
  const { products } = useStore();

  return (
    <section id="categories" className="py-20 bg-[#040c1a] border-t border-white/5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2.5">
            <span className="inline-block text-xs font-semibold uppercase tracking-widest text-[#b4f02e]">
              Browse Departments
            </span>
            <h2 className="font-serif-editorial text-3xl sm:text-5xl font-bold text-white">
              Shop by Category
            </h2>
            <p className="text-sm sm:text-base text-slate-400 max-w-xl">
              Explore seven curated departments designed for work, creativity, wellness, and
              everyday living.
            </p>
          </div>

          <button
            onClick={() => navigate('/shop')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-400 hover:text-[#b4f02e] transition-colors self-start md:self-auto cursor-pointer"
          >
            View Full Catalog <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {CATEGORY_VISUALS.map((cat, idx) => {
            const Icon = cat.icon;
            const itemCount = products.filter(
              (p) => p.category.toLowerCase() === cat.name.toLowerCase()
            ).length;

            return (
              <motion.div
                key={cat.name}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ delay: idx * 0.05 }}
                whileHover={{ y: -5 }}
                onClick={() => navigate(`/shop?category=${encodeURIComponent(cat.name)}`)}
                className={`group relative rounded-2xl p-5 bg-gradient-to-br ${cat.accent} bg-[#0b1324] border hover:border-[#b4f02e]/60 transition-all cursor-pointer overflow-hidden flex flex-col justify-between min-h-[190px] ${
                  idx === 0 ? 'lg:col-span-2' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-4 relative z-10">
                  <div className="w-11 h-11 rounded-xl bg-[#050d1c]/80 border border-white/10 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-[#050d1c]/75 text-slate-200 border border-white/10">
                    {itemCount} {itemCount === 1 ? 'Item' : 'Items'}
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#b4f02e] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </span>
                </div>

                <div className="flex items-end justify-between gap-4 pt-6 relative z-10">
                  <div className="space-y-1 max-w-[70%]">
                    <h3 className="text-lg font-bold text-white group-hover:text-[#b4f02e] transition-colors">
                      {cat.name}
                    </h3>
                    <p className="text-xs text-slate-300/85 line-clamp-2">{cat.subtitle}</p>
                  </div>

                  <img
                    src={cat.image}
                    alt={cat.name}
                    loading="lazy"
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-white/10 shadow-lg group-hover:scale-105 transition-transform shrink-0"
                  />
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
