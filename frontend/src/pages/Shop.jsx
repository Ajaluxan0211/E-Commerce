import React from 'react';
import ShopSection from '../components/ShopSection';
import NewsletterSection from '../components/NewsletterSection';

export default function Shop() {
  return (
    <div className="pt-20">
      <div className="bg-gradient-to-b from-[#07182c] to-[#050b16] pt-10 pb-4 border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-2">
          <span className="text-xs font-semibold uppercase tracking-widest text-[#b4f02e]">
            Official Storefront
          </span>
          <h1 className="font-serif-editorial text-3xl sm:text-5xl font-bold text-white">
            Explore Our Catalog
          </h1>
          <p className="text-sm sm:text-base text-slate-400 max-w-2xl">
            Filter by category, price range, or brand to discover studio audio, smart tech, and
            everyday lifestyle essentials.
          </p>
        </div>
      </div>
      <ShopSection />
      <NewsletterSection />
    </div>
  );
}
