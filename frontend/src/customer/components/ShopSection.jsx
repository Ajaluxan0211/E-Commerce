import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  SlidersHorizontal,
  LayoutGrid,
  List,
  Check,
  X,
  RotateCcw,
} from 'lucide-react';
import { BRANDS as DEFAULT_BRANDS, CATEGORIES as DEFAULT_CATEGORIES } from '../../shared/utils/catalogData';
import { useStore } from '../../shared/contexts/StoreContext';
import ProductCard from './ProductCard';

export default function ShopSection({ initialCategory = 'All Categories' }) {
  const [searchParams] = useSearchParams();
  const {
    products,
    categories,
    backendConnected,
    wishlist,
    wishlistOnly,
    setWishlistOnly,
    notify,
  } = useStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('featured');
  const [selectedCategory, setSelectedCategory] = useState(
    searchParams.get('category') || initialCategory
  );
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [selectedBrands, setSelectedBrands] = useState([]);
  const [viewMode, setViewMode] = useState('grid');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    const catParam = searchParams.get('category');
    setSelectedCategory(catParam || initialCategory);
  }, [searchParams, initialCategory]);

  const categoryNames = useMemo(() => {
    const activeCats = (Array.isArray(categories) ? categories : []).filter(
      (c) => c && c.active !== false && c.name
    );
    const set = new Set(
      backendConnected
        ? activeCats.map((c) => c.name)
        : DEFAULT_CATEGORIES.filter((c) => c !== 'All Categories')
    );
    if (!backendConnected) {
      activeCats.forEach((c) => set.add(c.name));
    }
    products.forEach((p) => {
      if (p?.category && !p.archived) set.add(p.category);
    });
    return ['All Categories', ...Array.from(set)];
  }, [categories, products, backendConnected]);

  const availableBrands = useMemo(() => {
    const set = new Set(backendConnected && products.length > 0 ? [] : DEFAULT_BRANDS);
    products.forEach((p) => {
      if (p?.brand && !p.archived) set.add(p.brand);
    });
    return Array.from(set);
  }, [products, backendConnected]);

  const toggleBrand = (brand) => {
    setSelectedBrands((prev) =>
      prev.includes(brand) ? prev.filter((b) => b !== brand) : [...prev, brand]
    );
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setSortBy('featured');
    setSelectedCategory('All Categories');
    setMinPrice('');
    setMaxPrice('');
    setSelectedBrands([]);
    setWishlistOnly(false);
  };

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const min = minPrice !== '' ? parseFloat(minPrice) : 0;
    const max = maxPrice !== '' ? parseFloat(maxPrice) : Infinity;

    const list = products.filter((product) => {
      const matchesSearch =
        !query ||
        product.name.toLowerCase().includes(query) ||
        product.description.toLowerCase().includes(query) ||
        product.brand.toLowerCase().includes(query) ||
        product.category.toLowerCase().includes(query);

      const matchesCategory =
        selectedCategory === 'All Categories' || product.category === selectedCategory;

      const matchesPrice = product.price >= min && product.price <= max;

      const matchesBrand =
        selectedBrands.length === 0 || selectedBrands.includes(product.brand);

      const matchesWishlist = !wishlistOnly || wishlist.includes(product.id);

      return matchesSearch && matchesCategory && matchesPrice && matchesBrand && matchesWishlist;
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'price-asc':
          return a.price - b.price;
        case 'price-desc':
          return b.price - a.price;
        case 'rating':
          return b.rating - a.rating || b.reviews - a.reviews;
        case 'reviews':
          return b.reviews - a.reviews;
        default:
          return (b.featuredScore || 0) - (a.featuredScore || 0);
      }
    });
  }, [
    products,
    searchQuery,
    sortBy,
    selectedCategory,
    minPrice,
    maxPrice,
    selectedBrands,
    wishlistOnly,
    wishlist,
  ]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedCategory !== 'All Categories' ||
    minPrice !== '' ||
    maxPrice !== '' ||
    selectedBrands.length > 0 ||
    wishlistOnly;

  return (
    <section id="shop" className="py-16 bg-[#050b16] border-t border-white/5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Search Bar */}
        <div className="mb-8">
          <div className="relative flex items-center bg-[#0f182a] border border-white/10 focus-within:border-sky-500/60 focus-within:shadow-[0_0_24px_rgba(14,165,233,0.18)] rounded-xl transition-all">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products, brands, or categories..."
              className="w-full bg-transparent px-4 sm:px-5 py-3.5 text-sm sm:text-base text-white placeholder:text-slate-400 focus:outline-none"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="p-2 mr-1 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <div className="pr-4 text-slate-400">
              <Search className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Mobile Filter Toggle */}
        <div className="lg:hidden mb-4 flex items-center justify-between">
          <button
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0b1222] border border-white/10 text-sm font-medium text-white cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-sky-400" />
            {mobileFiltersOpen ? 'Hide Filters' : 'Show Filters'}
          </button>
          <span className="text-sm font-semibold text-white">
            {filteredProducts.length} {filteredProducts.length === 1 ? 'Product' : 'Products'}
          </span>
        </div>

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Left Filters Sidebar */}
          <aside
            className={`lg:col-span-3 bg-[#0b1220] border border-white/[0.08] rounded-2xl p-5 space-y-6 lg:sticky lg:top-24 ${
              mobileFiltersOpen ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-sky-400" />
                Filters
              </h3>
              {hasActiveFilters && (
                <button
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-400">Sort By</label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="w-full bg-[#131d31] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500 cursor-pointer"
              >
                <option value="featured">Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="rating">Top Rated</option>
                <option value="reviews">Most Reviewed</option>
              </select>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-400">Category</p>
              <div className="space-y-2">
                {categoryNames.map((category) => {
                  const checked = selectedCategory === category;
                  return (
                    <label
                      key={category}
                      onClick={() => setSelectedCategory(category)}
                      className="flex items-center gap-2.5 text-sm cursor-pointer group"
                    >
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${
                          checked
                            ? 'border-sky-400 bg-sky-500/20'
                            : 'border-slate-600 group-hover:border-slate-400'
                        }`}
                      >
                        {checked && <span className="w-2 h-2 rounded-full bg-white" />}
                      </span>
                      <span
                        className={
                          checked ? 'text-white font-medium' : 'text-slate-300 group-hover:text-white'
                        }
                      >
                        {category}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-400">Price Range</p>
              <div className="space-y-2">
                <input
                  type="number"
                  min="0"
                  placeholder="Min ($)"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  className="w-full bg-[#131d31] border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Max ($)"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="w-full bg-[#131d31] border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  { label: '< $100', min: '', max: '100' },
                  { label: '$100–$300', min: '100', max: '300' },
                  { label: '$300+', min: '300', max: '' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    onClick={() => {
                      setMinPrice(preset.min);
                      setMaxPrice(preset.max);
                    }}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-white/5 hover:bg-sky-500/20 text-slate-300 hover:text-sky-200 border border-white/10 transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-400">Brand</p>
              <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {availableBrands.map((brand) => {
                  const checked = selectedBrands.includes(brand);
                  return (
                    <label
                      key={brand}
                      onClick={() => toggleBrand(brand)}
                      className="flex items-center gap-2.5 text-sm cursor-pointer group"
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                          checked
                            ? 'bg-sky-500 border-sky-400 text-white'
                            : 'border-slate-600 bg-transparent group-hover:border-slate-400'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <span
                        className={
                          checked ? 'text-white font-medium' : 'text-slate-300 group-hover:text-white'
                        }
                      >
                        {brand}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <button
              onClick={() => {
                setMobileFiltersOpen(false);
                notify(`Filters applied (${filteredProducts.length} products)`, 'info');
              }}
              className="w-full py-2.5 rounded-xl bg-[#0ea5e9] hover:bg-[#0284c7] text-white font-semibold text-sm shadow-[0_6px_20px_rgba(14,165,233,0.3)] transition-all active:scale-[0.98] cursor-pointer"
            >
              {hasActiveFilters ? `Apply Filters (${filteredProducts.length})` : 'Apply Filters'}
            </button>
          </aside>

          {/* Right Product Grid / List */}
          <div className="lg:col-span-9 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-xl sm:text-2xl font-bold text-white">
                  {filteredProducts.length} {filteredProducts.length === 1 ? 'Product' : 'Products'}
                </h2>
                {wishlistOnly && (
                  <button
                    onClick={() => setWishlistOnly(false)}
                    className="inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full bg-rose-500/15 text-rose-300 border border-rose-400/30 cursor-pointer"
                  >
                    Saved Wishlist <X className="w-3 h-3" />
                  </button>
                )}
                {selectedCategory !== 'All Categories' && (
                  <button
                    onClick={() => setSelectedCategory('All Categories')}
                    className="inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30 cursor-pointer"
                  >
                    {selectedCategory} <X className="w-3 h-3" />
                  </button>
                )}
                {selectedBrands.map((b) => (
                  <button
                    key={b}
                    onClick={() => toggleBrand(b)}
                    className="inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full bg-white/10 text-slate-200 border border-white/15 cursor-pointer"
                  >
                    {b} <X className="w-3 h-3" />
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 mr-1">View:</span>
                <button
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-[#1a253a] border-sky-400/50 text-white'
                      : 'bg-[#0b1220] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-[#1a253a] border-sky-400/50 text-white'
                      : 'bg-[#0b1220] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <List className="w-4 h-4" />
                </button>
              </div>
            </div>

            {filteredProducts.length === 0 ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="bg-[#0b1220] border border-white/10 rounded-2xl p-12 text-center space-y-4"
              >
                <p className="text-lg font-semibold text-white">No matching products found</p>
                <p className="text-sm text-slate-400">
                  Try widening your price range or clearing a category/brand filter.
                </p>
                <button
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-sm font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" /> Reset All Filters
                </button>
              </motion.div>
            ) : (
              <motion.div
                layout
                className={
                  viewMode === 'grid'
                    ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5'
                    : 'flex flex-col gap-4'
                }
              >
                <AnimatePresence>
                  {filteredProducts.map((product) => (
                    <ProductCard key={product.id} product={product} viewMode={viewMode} />
                  ))}
                </AnimatePresence>
              </motion.div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
