import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { HERO_VARIANTS, PRODUCTS as FALLBACK_PRODUCTS, CATEGORIES } from '../data/products';
import {
  fetchProducts,
  fetchCategories,
  fetchPublicPromos,
  fetchSiteSettings,
} from '../services/api';
import { AuthProvider, useAuthContext } from './AuthContext';
import { CartProvider, useCartContext } from './CartContext';

const CatalogContext = createContext(null);

function StoreCombinedBridge({
  children,
  products,
  categories,
  publicPromos,
  loadingProducts,
  backendConnected,
  siteSettings,
  refreshProducts,
  refreshSettings,
  toasts,
  notify,
}) {
  const auth = useAuthContext();
  const cartCtx = useCartContext();

  const [activeHeroVariant, setActiveHeroVariant] = useState(HERO_VARIANTS[0]);
  const [wishlistOnly, setWishlistOnly] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState(null);

  return (
    <CatalogContext.Provider
      value={{
        ...auth,
        ...cartCtx,
        products,
        categories,
        publicPromos,
        loadingProducts,
        backendConnected,
        siteSettings,
        refreshProducts,
        refreshSettings,
        activeHeroVariant,
        setActiveHeroVariant,
        wishlistOnly,
        setWishlistOnly,
        quickViewProduct,
        setQuickViewProduct,
        toasts,
        notify,
      }}
    >
      {children}
    </CatalogContext.Provider>
  );
}

export function StoreProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [products, setProducts] = useState(FALLBACK_PRODUCTS);
  const [categories, setCategories] = useState(() =>
    CATEGORIES.filter((c) => c !== 'All Categories').map((name, i) => ({
      id: i + 1,
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      description: '',
    }))
  );
  const [publicPromos, setPublicPromos] = useState([
    { code: 'AUREXA10', discountPercent: 10, minOrder: 0 },
    { code: 'WELCOME20', discountPercent: 20, minOrder: 100 },
    { code: 'VIP30', discountPercent: 30, minOrder: 300 },
  ]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [backendConnected, setBackendConnected] = useState(false);
  const [siteSettings, setSiteSettings] = useState({
    free_shipping_threshold: '150',
    standard_shipping_fee: '12',
    express_shipping_fee: '24',
    tax_rate_percent: '0',
  });

  const notify = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const refreshProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const [dbProducts, dbCats, dbPromos] = await Promise.all([
        fetchProducts(),
        fetchCategories().catch(() => null),
        fetchPublicPromos().catch(() => null),
      ]);
      if (Array.isArray(dbProducts)) {
        setProducts(dbProducts);
        setBackendConnected(true);
      }
      if (Array.isArray(dbCats) && dbCats.length > 0) {
        setCategories(dbCats);
      }
      if (Array.isArray(dbPromos) && dbPromos.length > 0) {
        setPublicPromos(dbPromos);
      }
    } catch {
      setBackendConnected(false);
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const s = await fetchSiteSettings();
      if (s && typeof s === 'object') {
        setSiteSettings((prev) => ({ ...prev, ...s }));
      }
    } catch {
      // keep defaults
    }
  }, []);

  useEffect(() => {
    refreshProducts();
    refreshSettings();
  }, [refreshProducts, refreshSettings]);

  return (
    <AuthProvider onNotify={notify}>
      <CartProvider
        onNotify={notify}
        products={products}
        siteSettings={siteSettings}
        backendConnected={backendConnected}
        onRefreshProducts={refreshProducts}
      >
        <StoreCombinedBridge
          products={products}
          categories={categories}
          publicPromos={publicPromos}
          loadingProducts={loadingProducts}
          backendConnected={backendConnected}
          siteSettings={siteSettings}
          refreshProducts={refreshProducts}
          refreshSettings={refreshSettings}
          toasts={toasts}
          notify={notify}
        >
          {children}
        </StoreCombinedBridge>
      </CartProvider>
    </AuthProvider>
  );
}

export function useStore() {
  const ctx = useContext(CatalogContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
