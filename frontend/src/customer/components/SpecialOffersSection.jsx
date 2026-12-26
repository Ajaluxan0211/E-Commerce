import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Flame, Tag, Copy, Check, ArrowRight } from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import { formatPromoBadge } from '../../shared/utils/productHelpers';

export default function SpecialOffersSection() {
  const navigate = useNavigate();
  const { publicPromos, currencySymbol, notify } = useStore();
  const [copiedCode, setCopiedCode] = useState('');

  const handleCopy = (code) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    notify(`Copied promo code "${code}" — apply it at checkout!`);
    setTimeout(() => setCopiedCode(''), 2000);
  };

  return (
    <section
      id="offers"
      className="py-20 bg-gradient-to-b from-[#050e1f] to-[#040b17] border-t border-white/5"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#b4f02e]">
              <Flame className="w-3.5 h-3.5" /> Special Offers & Discounts
            </span>
            <h2 className="font-serif-editorial text-3xl sm:text-5xl font-bold text-white">
              Seasonal Deals & Storewide Coupons
            </h2>
            <p className="text-slate-400 text-sm sm:text-base max-w-xl">
              Save across photography, beauty, fashion, and smart electronics — plus stack verified
              checkout promo codes for extra instant savings.
            </p>
          </div>

          <button
            onClick={() => navigate('/shop')}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-sm font-semibold text-white transition-colors self-start md:self-auto cursor-pointer"
          >
            Explore All Deals <ArrowRight className="w-4 h-4 text-[#b4f02e]" />
          </button>
        </div>

        {/* Multi-Category Featured Campaign Banners */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <motion.div
            whileHover={{ y: -4 }}
            className="relative overflow-hidden rounded-3xl p-7 sm:p-8 bg-gradient-to-br from-[#092742] via-[#06182c] to-[#040f1e] border border-sky-400/25 flex flex-col sm:flex-row items-center justify-between gap-6"
          >
            <div className="space-y-3 max-w-sm">
              <span className="inline-block text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#b4f02e] text-[#04101d]">
                Photography Spotlight • Save $300
              </span>
              <h3 className="text-2xl font-bold text-white">
                TechPro Mirrorless Camera & Lens Kit
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Full-frame 24.2MP mirrorless camera + dual prime lenses at $899 (was $1,199) with
                free insured courier delivery.
              </p>
              <button
                onClick={() => navigate('/shop?category=Photography')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] text-xs font-bold cursor-pointer"
              >
                Shop Photography Deals <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <img
              src="/images/camera.jpg"
              alt="Professional Camera"
              className="w-40 h-40 object-cover rounded-2xl shrink-0 shadow-2xl"
            />
          </motion.div>

          <motion.div
            whileHover={{ y: -4 }}
            className="relative overflow-hidden rounded-3xl p-7 sm:p-8 bg-gradient-to-br from-[#0a2c2a] via-[#081c28] to-[#050c1a] border border-emerald-400/25 flex flex-col sm:flex-row items-center justify-between gap-6"
          >
            <div className="space-y-3 max-w-sm">
              <span className="inline-block text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-sky-400 text-slate-950">
                Beauty & Lifestyle • Up to 42% OFF
              </span>
              <h3 className="text-2xl font-bold text-white">
                Organic Skincare & Wellness Essentials
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Cold-pressed botanical skincare sets, concentrated vitamin serums, and serene home
                aroma diffusers on seasonal sale.
              </p>
              <button
                onClick={() => navigate('/shop?category=Beauty')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold cursor-pointer"
              >
                Shop Beauty & Self-Care <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <img
              src="/images/skincare.svg"
              alt="Organic Skincare Set"
              className="w-40 h-40 object-cover rounded-2xl shrink-0 shadow-2xl"
            />
          </motion.div>
        </div>

        {/* Interactive Copyable Coupon Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {publicPromos.slice(0, 3).map((promo) => {
            const copied = copiedCode === promo.code;
            return (
              <div
                key={promo.code}
                className="glass-card rounded-2xl p-5 flex items-center justify-between gap-4 border-dashed border-white/20"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-[#b4f02e]" />
                    <span className="text-base font-bold text-white">
                      Extra {formatPromoBadge(promo, currencySymbol)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    {promo.minOrder > 0
                      ? `Valid on orders over ${currencySymbol}${promo.minOrder}`
                      : 'Valid on any multi-category order'}
                  </p>
                </div>

                <button
                  onClick={() => handleCopy(promo.code)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-[#b4f02e] hover:text-[#04101d] text-xs font-mono font-bold text-[#b4f02e] transition-colors cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {promo.code}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
