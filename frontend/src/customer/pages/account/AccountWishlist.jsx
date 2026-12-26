import React from 'react';
import { Link } from 'react-router-dom';
import { Heart, ShoppingBag, Trash2, AlertTriangle, ExternalLink } from 'lucide-react';
import { useStore } from '../../../shared/contexts/StoreContext';
import { resolveAssetUrl } from '../../../shared/api/api';
import { getProductUrl } from '../../../shared/utils/productHelpers';

export default function AccountWishlist() {
  const { wishlistItems, removeFromWishlist, moveWishlistToCart } = useStore();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            My Wishlist ({wishlistItems.length})
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Products saved to your account wishlist are synchronized across all your sessions.
          </p>
        </div>
        <Link
          to="/shop"
          className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-sky-300"
        >
          Browse More Products
        </Link>
      </div>

      {wishlistItems.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center space-y-4 border border-white/10">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-400/25 flex items-center justify-center mx-auto">
            <Heart className="w-8 h-8 text-rose-400" />
          </div>
          <h2 className="text-xl font-bold text-white">Your Wishlist is Empty</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Tap the heart icon on any product card or product details page to save items you love
            for later.
          </p>
          <Link
            to="/shop"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm"
          >
            Explore Catalog
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {wishlistItems.map((item) => {
            const isArchived = item.available === false;
            const isOutOfStock = !isArchived && (!item.inStock || Number(item.stock) <= 0);
            const canMoveToCart = !isArchived && !isOutOfStock;
            const hasDiscount = Number(item.originalPrice) > Number(item.price);

            return (
              <div
                key={item.id}
                className={`glass-card rounded-2xl p-4 sm:p-5 border flex flex-col justify-between gap-4 ${
                  isArchived || isOutOfStock ? 'border-rose-400/25' : 'border-white/10'
                }`}
              >
                <div className="flex items-start gap-4">
                  <img
                    src={resolveAssetUrl(item.image)}
                    alt={item.name}
                    className={`w-24 h-24 rounded-2xl object-cover bg-[#0c1629] border border-white/10 shrink-0 ${
                      isArchived || isOutOfStock ? 'opacity-50 grayscale' : ''
                    }`}
                  />

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-bold uppercase tracking-wider text-sky-400">
                        {item.brand || 'AUREXA'}
                      </span>
                      {isArchived ? (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-bold uppercase">
                          Unavailable
                        </span>
                      ) : isOutOfStock ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold uppercase">
                          Out of Stock
                        </span>
                      ) : (
                        <span className="text-emerald-400 font-semibold">In Stock</span>
                      )}
                    </div>

                    {isArchived ? (
                      <p className="text-base font-bold text-slate-300 truncate">{item.name}</p>
                    ) : (
                      <Link
                        to={getProductUrl(item)}
                        className="text-base font-bold text-white hover:text-sky-300 block truncate"
                      >
                        {item.name}
                      </Link>
                    )}

                    {!isArchived && (
                      <div className="flex items-baseline gap-2">
                        <span className="text-lg font-bold text-white">
                          ${Number(item.price).toFixed(2)}
                        </span>
                        {hasDiscount && (
                          <span className="text-xs text-slate-500 line-through">
                            ${Number(item.originalPrice).toFixed(2)}
                          </span>
                        )}
                      </div>
                    )}

                    {isArchived && (
                      <p className="text-xs text-rose-300 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> This item is no longer
                        available in the store catalog.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-white/10">
                  {canMoveToCart ? (
                    <button
                      type="button"
                      onClick={() => moveWishlistToCart(item)}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" /> Move to Cart
                    </button>
                  ) : !isArchived ? (
                    <Link
                      to={getProductUrl(item)}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-bold text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> View Product
                    </Link>
                  ) : (
                    <span className="flex-1 py-2.5 px-4 rounded-xl bg-white/[0.03] text-slate-500 font-semibold text-xs text-center">
                      Cannot Add to Cart
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => removeFromWishlist(item.id, item.name)}
                    className="py-2.5 px-3.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/25 text-rose-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
