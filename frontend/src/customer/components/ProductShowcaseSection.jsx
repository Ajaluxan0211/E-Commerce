import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import ProductCard from './ProductCard';

export default function ProductShowcaseSection({
  id,
  eyebrow,
  eyebrowColor = 'text-sky-400',
  title,
  subtitle,
  products = [],
  bgClass = 'bg-[#050b16]',
  enableTabs = false,
}) {
  const navigate = useNavigate();
  const [activeCat, setActiveCat] = useState('All');

  const tabs = useMemo(() => {
    if (!enableTabs) return [];
    const cats = Array.from(new Set(products.map((p) => p.category)));
    return ['All', ...cats.slice(0, 5)];
  }, [enableTabs, products]);

  const displayed = useMemo(() => {
    if (!enableTabs || activeCat === 'All') return products.slice(0, 4);
    return products.filter((p) => p.category === activeCat).slice(0, 4);
  }, [enableTabs, activeCat, products]);

  return (
    <section id={id} className={`py-20 ${bgClass} border-t border-white/5`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <span className={`inline-block text-xs font-semibold uppercase tracking-widest ${eyebrowColor}`}>
              {eyebrow}
            </span>
            <h2 className="font-serif-editorial text-3xl sm:text-5xl font-bold text-white">
              {title}
            </h2>
            {subtitle && <p className="text-sm sm:text-base text-slate-400">{subtitle}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {enableTabs && tabs.length > 1 && (
              <div className="flex flex-wrap gap-1.5 bg-white/[0.03] border border-white/10 p-1 rounded-xl">
                {tabs.map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveCat(tab)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      activeCat === tab
                        ? 'bg-[#b4f02e] text-[#04101d]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            )}

            <button
              onClick={() => navigate('/shop')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              <span>View All</span>
              <ArrowRight className="w-4 h-4 text-[#b4f02e]" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {displayed.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </section>
  );
}
