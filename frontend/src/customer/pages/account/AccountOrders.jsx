import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Package,
  Truck,
  FileText,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  ArrowUpDown,
} from 'lucide-react';
import { fetchMyOrders, resolveAssetUrl } from '../../../shared/api/api';
import { getColorName } from '../../../shared/utils/productHelpers';
import { ORDER_STATUS_LABELS } from '../../components/OrderTrackingView';

const STATUS_FILTERS = [
  { id: 'all', label: 'All Orders' },
  { id: 'pending_verification', label: 'Order Placed' },
  { id: 'verified', label: 'Processing' },
  { id: 'shipped', label: 'Shipped' },
  { id: 'out_for_delivery', label: 'Out for Delivery' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
];

const PAGE_LIMIT = 5;

export default function AccountOrders() {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);

  const [data, setData] = useState({
    orders: [],
    total: 0,
    page: 1,
    totalPages: 1,
    statusCounts: {},
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchMyOrders({
        search: debouncedSearch,
        status: statusFilter,
        sort: sortBy,
        page,
        limit: PAGE_LIMIT,
      });
      setData({
        orders: res.orders || [],
        total: Number(res.total || 0),
        page: Number(res.page || 1),
        totalPages: Number(res.totalPages || 1),
        statusCounts: res.statusCounts || {},
      });
    } catch {
      setData({ orders: [], total: 0, page: 1, totalPages: 1, statusCounts: {} });
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, sortBy, page]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">My Orders</h1>
          <p className="text-sm text-slate-400 mt-1">
            Search, filter, and inspect every order placed from your customer account.
          </p>
        </div>
        <Link
          to="/shop"
          className="px-4 py-2.5 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] text-xs font-bold"
        >
          + Place New Order
        </Link>
      </div>

      {/* Search + Sort Bar */}
      <div className="glass-card rounded-2xl p-4 sm:p-5 border border-white/10 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by order reference (e.g. AUX-...) or product name"
              className="w-full bg-[#0c1629] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ArrowUpDown className="w-4 h-4 text-slate-400" />
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className="bg-[#0c1629] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-500"
            >
              <option value="newest">Date: Newest First</option>
              <option value="oldest">Date: Oldest First</option>
              <option value="total_desc">Total: High to Low</option>
              <option value="total_asc">Total: Low to High</option>
            </select>
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_FILTERS.map((sf) => {
            const count = data.statusCounts?.[sf.id];
            const active = statusFilter === sf.id;
            return (
              <button
                key={sf.id}
                type="button"
                onClick={() => {
                  setStatusFilter(sf.id);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-500 text-white border-sky-400'
                    : 'bg-[#0b1322] text-slate-300 border-white/10 hover:text-white'
                }`}
              >
                {sf.label}
                {count !== undefined ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="glass-card rounded-3xl p-12 text-center text-sm text-slate-400 border border-white/10">
          Loading your order history...
        </div>
      ) : data.orders.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center space-y-3 border border-white/10">
          <Package className="w-10 h-10 text-slate-500 mx-auto" />
          <h2 className="text-lg font-bold text-white">No Matching Orders Found</h2>
          <p className="text-xs sm:text-sm text-slate-400">
            {debouncedSearch || statusFilter !== 'all'
              ? 'Try clearing your search query or selecting "All Orders".'
              : 'When you complete a purchase, your order history will appear here.'}
          </p>
          {(debouncedSearch || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setDebouncedSearch('');
                setStatusFilter('all');
                setPage(1);
              }}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {data.orders.map((order) => (
            <div
              key={order.id}
              className="glass-card rounded-3xl p-5 sm:p-6 border border-white/10 space-y-4"
            >
              {/* Order Card Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-white/10">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      to={`/account/orders/${order.orderNumber}`}
                      className="font-mono text-base sm:text-lg font-bold text-white hover:text-sky-300"
                    >
                      {order.orderNumber}
                    </Link>
                    <span
                      className={`text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${
                        order.status === 'cancelled'
                          ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                          : order.status === 'delivered'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                            : 'bg-sky-500/15 text-sky-300 border-sky-400/30'
                      }`}
                    >
                      {ORDER_STATUS_LABELS[order.status] || order.status}
                    </span>
                    <span
                      className={`text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                        order.paymentStatus === 'paid'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : order.paymentStatus === 'refunded'
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      Payment: {order.paymentStatus}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 flex flex-wrap items-center gap-2">
                    <span>Placed: {order.createdAt}</span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      <CreditCard className="w-3.5 h-3.5 text-sky-400" /> {order.paymentMethod}
                    </span>
                  </p>
                </div>

                <div className="text-left sm:text-right">
                  <span className="text-xs text-slate-400 block">Order Total</span>
                  <span className="text-xl font-bold text-[#b4f02e]">
                    ${Number(order.total).toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Purchased Items Preview */}
              <div className="space-y-2.5">
                {(order.items || []).map((item) => {
                  const v = item.selectedVariations || {};
                  const vParts = [
                    item.selectedColor ? getColorName(item.selectedColor) : null,
                    v.size,
                    v.model,
                    v.storage,
                  ].filter(Boolean);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#0b1528] border border-white/[0.06] text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={resolveAssetUrl(item.image)}
                          alt={item.name}
                          className="w-12 h-12 rounded-xl object-cover bg-slate-900 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-white truncate">{item.name}</p>
                          {vParts.length > 0 && (
                            <p className="text-[11px] text-sky-300 truncate mt-0.5">
                              {vParts.join(' • ')}
                            </p>
                          )}
                          <p className="text-slate-400 mt-0.5">
                            Qty {item.quantity} × ${Number(item.price).toFixed(2)}
                          </p>
                        </div>
                      </div>
                      <span className="font-bold text-white shrink-0">
                        ${(Number(item.price) * Number(item.quantity)).toFixed(2)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Footer Actions */}
              <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-400">
                  Destination: {order.customer?.city}
                </span>
                <div className="flex flex-wrap items-center gap-2.5">
                  <Link
                    to={`/account/orders/${order.orderNumber}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white"
                  >
                    <FileText className="w-3.5 h-3.5 text-sky-400" /> View Order Details
                  </Link>
                  <Link
                    to={`/account/tracking?order=${order.orderNumber}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-xs font-bold text-sky-300"
                  >
                    <Truck className="w-3.5 h-3.5" /> Track Shipment
                  </Link>
                </div>
              </div>
            </div>
          ))}

          {/* Pagination Controls */}
          {data.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-xs text-slate-400">
                Page <strong className="text-white">{data.page}</strong> of{' '}
                <strong className="text-white">{data.totalPages}</strong> ({data.total} orders)
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={data.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-2 rounded-xl bg-[#0b1528] border border-white/10 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                {Array.from({ length: data.totalPages }, (_, i) => i + 1).map((pg) => (
                  <button
                    key={pg}
                    type="button"
                    onClick={() => setPage(pg)}
                    className={`w-9 h-9 rounded-xl text-xs font-bold border cursor-pointer ${
                      pg === data.page
                        ? 'bg-[#b4f02e] text-[#04101d] border-[#b4f02e]'
                        : 'bg-[#0b1528] text-slate-300 border-white/10 hover:text-white'
                    }`}
                  >
                    {pg}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={data.page >= data.totalPages}
                  onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                  className="p-2 rounded-xl bg-[#0b1528] border border-white/10 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
