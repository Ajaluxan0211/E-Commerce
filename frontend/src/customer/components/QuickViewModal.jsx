import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Star, ShoppingCart, Heart, CheckCircle2, Plus, Minus } from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import { resolveAssetUrl } from '../../shared/api/api';
import { getProductUrl } from '../../shared/utils/productHelpers';

export default function QuickViewModal() {
  const navigate = useNavigate();
  const {
    quickViewProduct,
    setQuickViewProduct,
    addToCart,
    toggleWishlist,
    wishlist,
  } = useStore();

  const [qty, setQty] = useState(1);
  const [selectedColor, setSelectedColor] = useState(null);

  useEffect(() => {
    if (quickViewProduct) {
      setQty(1);
      setSelectedColor(quickViewProduct.colors?.[0] || '#17191f');
    }
  }, [quickViewProduct]);

  const isWishlisted = quickViewProduct ? wishlist.includes(quickViewProduct.id) : false;

  const handleAddAndOpen = () => {
    if (!quickViewProduct) return;
    addToCart(quickViewProduct, qty, selectedColor);
    setQuickViewProduct(null);
    navigate('/cart');
  };

  return (
    <AnimatePresence>
      {quickViewProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setQuickViewProduct(null)}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 18 }}
            className="relative z-10 w-full max-w-3xl bg-[#0a1324] border border-white/15 rounded-3xl overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-2"
          >
            <button
              onClick={() => setQuickViewProduct(null)}
              className="absolute top-4 right-4 z-20 p-2 rounded-full bg-black/50 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Left Image */}
            <div className="bg-[#101c33] flex items-center justify-center p-6 min-h-[280px]">
              <img
                src={resolveAssetUrl(quickViewProduct.image)}
                alt={quickViewProduct.name}
                className="w-full max-h-80 object-contain rounded-2xl"
              />
            </div>

            {/* Right Info */}
            <div className="p-6 sm:p-8 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${quickViewProduct.badgeColor}`}
                  >
                    {quickViewProduct.badge}
                  </span>
                  <span className="text-xs text-sky-400 font-semibold">
                    {quickViewProduct.brand} • {quickViewProduct.category}
                  </span>
                </div>

                <h3 className="text-2xl font-bold text-white">{quickViewProduct.name}</h3>

                <div className="flex items-center gap-2 text-xs">
                  <div className="flex items-center gap-0.5 text-amber-400">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className="w-3.5 h-3.5 fill-amber-400" />
                    ))}
                  </div>
                  <span className="font-bold text-white">{quickViewProduct.rating}</span>
                  <span className="text-slate-400">({quickViewProduct.reviews} reviews)</span>
                </div>

                <div className="flex items-baseline gap-3 pt-1">
                  <span className="text-2xl font-bold text-white">
                    ${quickViewProduct.price.toFixed(2)}
                  </span>
                  <span className="text-sm line-through text-slate-500">
                    ${quickViewProduct.originalPrice.toFixed(2)}
                  </span>
                </div>

                <p className="text-sm text-slate-300 leading-relaxed">
                  {quickViewProduct.description}
                </p>

                {/* Specs */}
                {quickViewProduct.specs && (
                  <ul className="space-y-1.5 pt-1">
                    {quickViewProduct.specs.map((spec) => (
                      <li key={spec} className="flex items-center gap-2 text-xs text-slate-300">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#b4f02e] shrink-0" />
                        {spec}
                      </li>
                    ))}
                  </ul>
                )}

                {/* Color Swatches */}
                {quickViewProduct.colors && (
                  <div className="pt-2 flex items-center gap-2">
                    <span className="text-xs text-slate-400 mr-1">Finish:</span>
                    {quickViewProduct.colors.map((c) => (
                      <button
                        key={c}
                        onClick={() => setSelectedColor(c)}
                        className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                          selectedColor === c ? 'border-[#b4f02e] scale-110' : 'border-white/25'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Bottom Actions */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center gap-3">
                  <div className="inline-flex items-center gap-2 bg-[#131e33] border border-white/10 rounded-xl px-3 py-2.5">
                    <button
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      className="text-slate-300 hover:text-white cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="text-sm font-bold text-white min-w-[20px] text-center">
                      {qty}
                    </span>
                    <button
                      onClick={() => setQty((q) => q + 1)}
                      className="text-slate-300 hover:text-white cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    onClick={handleAddAndOpen}
                    className="flex-1 py-3 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ShoppingCart className="w-4 h-4" /> Add to Cart
                  </button>

                  <button
                    onClick={() => toggleWishlist(quickViewProduct)}
                    className="p-3 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 cursor-pointer"
                    aria-label="Save to wishlist"
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        isWishlisted ? 'fill-rose-500 text-rose-500' : 'text-slate-300'
                      }`}
                    />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const url = getProductUrl(quickViewProduct);
                    setQuickViewProduct(null);
                    navigate(url);
                  }}
                  className="w-full text-center text-xs font-semibold text-sky-400 hover:text-[#b4f02e] transition-colors cursor-pointer"
                >
                  View Full Product Details & Variations →
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
