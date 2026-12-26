import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Star, Heart, Eye, ShoppingCart, Check } from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import { resolveAssetUrl } from '../../shared/api/api';
import { getProductUrl } from '../../shared/utils/productHelpers';

export default function ProductCard({ product, viewMode = 'grid' }) {
  const navigate = useNavigate();
  const {
    addToCart,
    toggleWishlist,
    wishlist,
    setQuickViewProduct,
    lowStockThreshold,
    currencySymbol,
    notify,
  } = useStore();
  const [isAdded, setIsAdded] = useState(false);

  const isWishlisted = wishlist.includes(product.id);
  const outOfStock = product.inStock === false || (product.stock !== undefined && product.stock <= 0);

  const discountPercent =
    product.originalPrice && product.originalPrice > product.price
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : 0;

  const handleAdd = (e) => {
    e.stopPropagation();
    if (outOfStock) {
      notify(`"${product.name}" is out of stock`, 'info');
      return;
    }
    addToCart(product, 1);
    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 1100);
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94 }}
      transition={{ duration: 0.25 }}
      whileHover={{ y: -4 }}
      onClick={() => navigate(getProductUrl(product))}
      className={`group bg-[#0b1322] border border-white/[0.08] hover:border-sky-400/40 rounded-2xl overflow-hidden shadow-lg hover:shadow-[0_14px_34px_rgba(2,132,199,0.16)] transition-all cursor-pointer ${
        viewMode === 'list' ? 'flex flex-col sm:flex-row' : 'flex flex-col'
      }`}
    >
      <div
        className={`relative bg-[#101a2e] overflow-hidden ${
          viewMode === 'list' ? 'sm:w-64 h-56 sm:h-auto shrink-0' : 'h-52 w-full'
        }`}
      >
        <img
          src={resolveAssetUrl(product.image)}
          alt={product.name}
          loading="lazy"
          className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ${
            outOfStock ? 'opacity-50 grayscale' : ''
          }`}
        />

        <div className="absolute top-3 left-3 flex items-center gap-1.5">
          <span
            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow ${product.badgeColor}`}
          >
            {product.badge}
          </span>
          {discountPercent > 0 && (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#04101d]/85 text-[#b4f02e] border border-[#b4f02e]/35 backdrop-blur-sm">
              -{discountPercent}%
            </span>
          )}
        </div>

        {outOfStock ? (
          <span className="absolute bottom-3 left-3 text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-rose-600 text-white">
            Sold Out
          </span>
        ) : product.stock !== undefined && product.stock <= (lowStockThreshold || 10) ? (
          <span className="absolute bottom-3 left-3 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/90 text-slate-950">
            Only {product.stock} left
          </span>
        ) : null}

        <div className="absolute top-3 right-3 flex flex-col gap-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              toggleWishlist(product);
            }}
            aria-label="Toggle wishlist"
            className="w-8 h-8 rounded-full bg-slate-950/70 backdrop-blur border border-white/15 flex items-center justify-center text-white hover:scale-110 transition-transform cursor-pointer"
          >
            <Heart
              className={`w-4 h-4 ${
                isWishlisted ? 'fill-rose-500 text-rose-500' : 'text-slate-200'
              }`}
            />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setQuickViewProduct(product);
            }}
            aria-label="Quick view"
            className="w-8 h-8 rounded-full bg-slate-950/70 backdrop-blur border border-white/15 flex items-center justify-center text-slate-200 opacity-0 group-hover:opacity-100 hover:text-sky-300 transition-all cursor-pointer"
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-0.5 text-amber-400">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="w-3.5 h-3.5 fill-amber-400" />
                ))}
              </div>
              <span className="text-xs font-bold text-white">
                {Number(product.rating || 4.8).toFixed(1)}
              </span>
              <span className="text-xs text-slate-400">({product.reviews})</span>
            </div>
            <span className="text-[11px] font-medium text-sky-400/90">{product.category}</span>
          </div>

          <h3 className="text-base font-bold text-white group-hover:text-sky-300 transition-colors">
            {product.name}
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 line-clamp-2 leading-relaxed">
            {product.description}
          </p>
        </div>

        <div className="pt-2 flex items-center justify-between gap-3">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold text-white">
              {currencySymbol || '$'}{Number(product.price).toFixed(2)}
            </span>
            {product.originalPrice > product.price && (
              <span className="text-xs text-slate-500 line-through">
                {currencySymbol || '$'}{Number(product.originalPrice).toFixed(2)}
              </span>
            )}
          </div>

          <motion.button
            whileTap={{ scale: 0.94 }}
            disabled={outOfStock}
            onClick={handleAdd}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              outOfStock
                ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                : isAdded
                  ? 'bg-[#b4f02e] text-[#04101d]'
                  : 'bg-[#0ea5e9] hover:bg-[#0284c7] text-white shadow-[0_4px_14px_rgba(14,165,233,0.28)]'
            }`}
          >
            {outOfStock ? (
              'Out of Stock'
            ) : isAdded ? (
              <>
                <Check className="w-3.5 h-3.5 stroke-[2.5]" /> Added
              </>
            ) : (
              <>
                <ShoppingCart className="w-3.5 h-3.5" /> Add to Cart
              </>
            )}
          </motion.button>
        </div>
      </div>
    </motion.article>
  );
}
