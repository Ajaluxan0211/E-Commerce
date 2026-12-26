import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MessageSquareQuote,
  Star,
  Search,
  Trash2,
  ExternalLink,
  RotateCcw,
  AlertCircle,
  Sparkles,
  AlertTriangle,
  Package,
} from 'lucide-react';
import StatsCard from '../components/StatsCard';
import ConfirmDialog from '../components/ConfirmDialog';
import { useStore } from '../../shared/contexts/StoreContext';
import {
  adminFetchReviews,
  adminDeleteReview,
  resolveAssetUrl,
} from '../../shared/api/api';
import { getProductUrl } from '../../shared/utils/productHelpers';

export default function Reviews() {
  const { products, refreshProducts, notify } = useStore();

  const [summary, setSummary] = useState({
    totalReviews: 0,
    averageRating: 0,
    fiveStarCount: 0,
    lowRatingCount: 0,
    reviewedProductsCount: 0,
  });
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [search, setSearch] = useState('');
  const [ratingFilter, setRatingFilter] = useState('all');
  const [productFilter, setProductFilter] = useState('');
  const [sortBy, setSortBy] = useState('newest');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await adminFetchReviews({
        search: search.trim(),
        rating: ratingFilter,
        productId: productFilter,
      });
      setSummary(
        res?.summary || {
          totalReviews: 0,
          averageRating: 0,
          fiveStarCount: 0,
          lowRatingCount: 0,
          reviewedProductsCount: 0,
        }
      );
      setReviews(Array.isArray(res?.reviews) ? res.reviews : []);
    } catch (err) {
      const msg = err.message || 'Could not load product reviews';
      setErrorMsg(msg);
      notify(msg, 'info');
    } finally {
      setLoading(false);
    }
  }, [search, ratingFilter, productFilter, notify]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadReviews();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadReviews]);

  const sortedReviews = useMemo(() => {
    const list = [...reviews];
    if (sortBy === 'oldest') {
      list.sort((a, b) => a.id - b.id);
    } else if (sortBy === 'rating_desc') {
      list.sort((a, b) => b.rating - a.rating || b.id - a.id);
    } else if (sortBy === 'rating_asc') {
      list.sort((a, b) => a.rating - b.rating || b.id - a.id);
    } else {
      list.sort((a, b) => b.id - a.id);
    }
    return list;
  }, [reviews, sortBy]);

  const hasFilters =
    search.trim() !== '' || ratingFilter !== 'all' || productFilter !== '';

  const resetFilters = () => {
    setSearch('');
    setRatingFilter('all');
    setProductFilter('');
    setSortBy('newest');
  };

  const executeDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await adminDeleteReview(deleteTarget.id);
      notify(`Removed review by "${deleteTarget.authorName}"`, 'info');
      setDeleteTarget(null);
      await Promise.all([loadReviews(), refreshProducts()]);
    } catch (err) {
      notify(err.message || 'Failed to delete review', 'info');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            Product Reviews & Ratings
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Monitor verified customer product reviews, filter by rating or SKU, and moderate
            storefront feedback.
          </p>
        </div>

        <button
          type="button"
          onClick={loadReviews}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-bold text-slate-200 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 text-sky-400" /> Refresh Reviews
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatsCard
          title="Submitted Reviews"
          value={loading ? '—' : summary.totalReviews}
          subtitle={`Across ${summary.reviewedProductsCount} catalog SKU(s)`}
          icon={MessageSquareQuote}
          accentClass="text-sky-300 bg-sky-500/15 border-sky-400/30"
        />
        <StatsCard
          title="Average Rating"
          value={
            loading
              ? '—'
              : summary.totalReviews > 0
                ? `${Number(summary.averageRating).toFixed(2)} ★`
                : '—'
          }
          subtitle="Live SQLite review average"
          icon={Star}
        />
        <StatsCard
          title="5-Star Praises"
          value={loading ? '—' : summary.fiveStarCount}
          subtitle="Top customer satisfaction"
          icon={Sparkles}
          accentClass="text-emerald-300 bg-emerald-500/15 border-emerald-400/30"
        />
        <StatsCard
          title="Needs Attention (≤ 3★)"
          value={loading ? '—' : summary.lowRatingCount}
          subtitle="Click filter below to inspect"
          icon={AlertTriangle}
          accentClass="text-amber-300 bg-amber-500/15 border-amber-400/30"
          onClick={() => setRatingFilter((prev) => (prev === 'low' ? 'all' : 'low'))}
        />
      </div>

      {/* Search, Filter & Sort Toolbar */}
      <div className="glass-card rounded-2xl p-4 border border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-5 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search author, comment, product name, or SKU..."
            className="w-full bg-[#0b1322] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-white focus:outline-none focus:border-sky-500"
          />
        </div>

        <div className="lg:col-span-3">
          <select
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
            className="w-full bg-[#0b1322] border border-white/10 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
          >
            <option value="">All Products</option>
            {(products || []).map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <select
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value)}
            className="w-full bg-[#0b1322] border border-white/10 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
          >
            <option value="all">All Ratings</option>
            <option value="5">5 Stars Only</option>
            <option value="4">4 Stars Only</option>
            <option value="3">3 Stars Only</option>
            <option value="low">Needs Attention (1–3★)</option>
          </select>
        </div>

        <div className="lg:col-span-2 flex gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="w-full bg-[#0b1322] border border-white/10 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="rating_desc">Highest Rated</option>
            <option value="rating_asc">Lowest Rated</option>
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              title="Clear filters"
              className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Error State */}
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-400/30 text-xs text-rose-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={loadReviews}
            className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-white font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading / Empty / Reviews List */}
      {loading ? (
        <div className="glass-card rounded-2xl p-12 text-center text-sm text-slate-400 border border-white/10">
          Loading customer product reviews...
        </div>
      ) : sortedReviews.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center space-y-3 border border-white/10">
          <div className="w-12 h-12 rounded-2xl bg-sky-500/10 border border-sky-400/25 flex items-center justify-center mx-auto text-sky-400">
            <MessageSquareQuote className="w-6 h-6" />
          </div>
          <h2 className="text-base sm:text-lg font-bold text-white">
            {hasFilters ? 'No Matching Reviews Found' : 'No Customer Reviews Submitted Yet'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
            {hasFilters
              ? 'Try clearing your search or rating filters to view all recorded product reviews.'
              : 'Reviews submitted by customers on Product Details pages appear here automatically for moderation.'}
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Filters
            </button>
          ) : (
            <Link
              to="/shop"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-xs font-bold text-sky-300"
            >
              <Package className="w-3.5 h-3.5" /> View Storefront Products
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {sortedReviews.map((rev) => (
            <div
              key={rev.id}
              className="glass-card rounded-2xl p-5 sm:p-6 border border-white/10 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
            >
              <div className="flex items-start gap-4 min-w-0 flex-1">
                <img
                  src={resolveAssetUrl(rev.productImage)}
                  alt={rev.productName}
                  className="w-14 h-14 rounded-xl object-cover bg-[#0c1629] border border-white/10 shrink-0"
                />
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-white">{rev.authorName}</span>
                    <div className="flex items-center gap-0.5 text-amber-400">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < rev.rating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-600'
                          }`}
                        />
                      ))}
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        rev.rating >= 4
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {rev.rating}.0 / 5.0
                    </span>
                    <span className="text-xs text-slate-500 font-mono">{rev.createdAt}</span>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed bg-[#0a1324] border border-white/[0.06] rounded-xl p-3.5">
                    &ldquo;{rev.comment}&rdquo;
                  </p>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span>Product:</span>
                    <Link
                      to={getProductUrl({ id: rev.productId, name: rev.productName })}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-sky-300 hover:text-[#b4f02e]"
                    >
                      {rev.productName}
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                    <span className="font-mono text-[11px] text-slate-500">
                      ({rev.productSku})
                    </span>
                    <span className="text-slate-600">•</span>
                    <span>{rev.productCategory}</span>
                  </div>
                </div>
              </div>

              <div className="flex sm:flex-col items-end justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(rev)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/25 text-xs font-bold text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete review by "${deleteTarget?.authorName}"?`}
        description={`This review on "${deleteTarget?.productName}" will be permanently removed and the product's aggregate rating will be recalculated.`}
        confirmLabel="Delete Review"
        busy={deleteBusy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={executeDelete}
      />
    </div>
  );
}
