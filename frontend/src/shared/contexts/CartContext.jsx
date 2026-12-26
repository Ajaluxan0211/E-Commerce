import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuthContext } from './AuthContext';
import {
  fetchSyncedCart,
  saveSyncedCart,
  fetchSyncedWishlist,
  addSyncedWishlistItem,
  removeSyncedWishlistItem,
  syncWishlistBulk,
  validateCartWithBackend,
  validatePromoCode,
} from '../api/api';

import { buildVariantKey } from '../utils/productHelpers';

export { buildVariantKey };

const CartContext = createContext(null);

function sanitizeQty(value, fallback = 1) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(1, Math.floor(parsed));
}

function mergeCartLists(primary = [], secondary = [], productsMap = new Map()) {
  const map = new Map();
  const skuAllocated = new Map();

  for (const list of [primary, secondary]) {
    if (!Array.isArray(list)) continue;
    for (const rawItem of list) {
      if (!rawItem || !rawItem.id) continue;
      const skuId = Number(rawItem.id);
      if (!Number.isFinite(skuId) || skuId <= 0) continue;

      const color = rawItem.selectedColor || rawItem.colors?.[0] || '#17191f';
      const variations = rawItem.selectedVariations || {};
      const key = rawItem.variantKey || buildVariantKey(skuId, color, variations);
      const liveProd = productsMap.get(skuId);
      if (liveProd && (liveProd.archived || liveProd.inStock === false)) continue;

      const maxStock = Number(liveProd?.stock ?? rawItem.stock ?? 99);
      if (maxStock <= 0) continue;

      const alreadyAllocated = skuAllocated.get(skuId) || 0;
      const remainingForSku = Math.max(0, maxStock - alreadyAllocated);
      if (remainingForSku <= 0) continue;

      const addQty = Math.min(remainingForSku, sanitizeQty(rawItem.quantity, 1));
      if (addQty <= 0) continue;

      skuAllocated.set(skuId, alreadyAllocated + addQty);

      if (map.has(key)) {
        const existing = map.get(key);
        map.set(key, {
          ...existing,
          quantity: existing.quantity + addQty,
        });
      } else {
        map.set(key, {
          ...rawItem,
          ...(liveProd
            ? {
                name: liveProd.name,
                brand: liveProd.brand,
                category: liveProd.category,
                price: liveProd.price,
                originalPrice: liveProd.originalPrice,
                stock: liveProd.stock,
                inStock: liveProd.inStock,
              }
            : {}),
          id: skuId,
          selectedColor: color,
          selectedVariations: variations,
          variantKey: key,
          quantity: addQty,
        });
      }
    }
  }

  return Array.from(map.values());
}

export function CartProvider({
  children,
  onNotify,
  products = [],
  siteSettings = {},
  backendConnected = false,
  onRefreshProducts,
}) {
  const { user, loadingAuth } = useAuthContext();

  const [rawCart, setRawCart] = useState(() => {
    try {
      const saved = localStorage.getItem('aurexa_cart');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [savedForLater, setSavedForLater] = useState(() => {
    try {
      const saved = localStorage.getItem('aurexa_saved_later');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [wishlist, setWishlist] = useState(() => {
    try {
      const saved = localStorage.getItem('aurexa_wishlist');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed)
        ? parsed.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0)
        : [];
    } catch {
      return [];
    }
  });
  const [syncedWishlistItems, setSyncedWishlistItems] = useState([]);

  const [appliedPromo, setAppliedPromo] = useState(() => {
    try {
      const saved = localStorage.getItem('aurexa_applied_promo');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [deliveryOption, setDeliveryOption] = useState('standard');

  const productsMap = useMemo(() => {
    const m = new Map();
    for (const p of products) {
      if (p?.id !== undefined) m.set(Number(p.id), p);
    }
    return m;
  }, [products]);

  // Reconcile cart items dynamically with authoritative catalog prices & stock
  const cart = useMemo(() => {
    return rawCart.map((item) => {
      const color = item.selectedColor || item.colors?.[0] || '#17191f';
      const variations = item.selectedVariations || {};
      const variantKey = item.variantKey || buildVariantKey(item.id, color, variations);
      const live = productsMap.get(Number(item.id));
      if (!live) {
        return {
          ...item,
          selectedColor: color,
          selectedVariations: variations,
          variantKey,
        };
      }
      return {
        ...item,
        name: live.name,
        brand: live.brand,
        category: live.category,
        price: Number(live.price),
        originalPrice: Number(live.originalPrice ?? live.price),
        stock: Number(live.stock),
        inStock: Boolean(live.inStock) && Number(live.stock) > 0,
        selectedColor: color,
        selectedVariations: variations,
        variantKey,
      };
    });
  }, [rawCart, productsMap]);

  // Persist cart, savedForLater, wishlist & promo locally for page refresh resilience
  useEffect(() => {
    try {
      localStorage.setItem('aurexa_cart', JSON.stringify(rawCart));
    } catch {
      // ignore
    }
  }, [rawCart]);

  useEffect(() => {
    try {
      localStorage.setItem('aurexa_saved_later', JSON.stringify(savedForLater));
    } catch {
      // ignore
    }
  }, [savedForLater]);

  useEffect(() => {
    try {
      localStorage.setItem('aurexa_wishlist', JSON.stringify(wishlist));
    } catch {
      // ignore
    }
  }, [wishlist]);

  useEffect(() => {
    try {
      if (appliedPromo) {
        localStorage.setItem('aurexa_applied_promo', JSON.stringify(appliedPromo));
      } else {
        localStorage.removeItem('aurexa_applied_promo');
      }
    } catch {
      // ignore
    }
  }, [appliedPromo]);

  // Handle authenticated account cart synchronization, guest merge, and strict cross-account isolation
  const prevUserIdRef = useRef(undefined);
  const syncingFromServerRef = useRef(false);
  const rawCartRef = useRef(rawCart);
  const savedForLaterRef = useRef(savedForLater);
  const dirtyWhileAuthedRef = useRef(false);

  useEffect(() => {
    rawCartRef.current = rawCart;
  }, [rawCart]);

  useEffect(() => {
    savedForLaterRef.current = savedForLater;
  }, [savedForLater]);

  const getLocalCartOwner = () => {
    try {
      return localStorage.getItem('aurexa_cart_owner') || 'guest';
    } catch {
      return 'guest';
    }
  };

  const setLocalCartOwner = (owner) => {
    try {
      localStorage.setItem('aurexa_cart_owner', String(owner || 'guest'));
    } catch {
      // ignore
    }
  };

  const wishlistRef = useRef(wishlist);
  useEffect(() => {
    wishlistRef.current = wishlist;
  }, [wishlist]);

  const getLocalWishlistOwner = () => {
    try {
      return localStorage.getItem('aurexa_wishlist_owner') || 'guest';
    } catch {
      return 'guest';
    }
  };

  const setLocalWishlistOwner = (owner) => {
    try {
      localStorage.setItem('aurexa_wishlist_owner', String(owner || 'guest'));
    } catch {
      // ignore
    }
  };

  // Hydrated wishlist items (includes unavailable/removed items synced from backend)
  const wishlistItems = useMemo(() => {
    const syncedMap = new Map();
    for (const item of syncedWishlistItems) {
      if (item?.id !== undefined) syncedMap.set(Number(item.id), item);
    }

    return wishlist
      .map((rawId) => {
        const pid = Number(rawId);
        const synced = syncedMap.get(pid);
        if (synced && synced.available === false) {
          return {
            ...synced,
            available: false,
            inStock: false,
            stock: 0,
          };
        }
        const live = productsMap.get(pid);
        if (live) {
          const isArchived = Boolean(live.archived);
          return {
            ...live,
            available: !isArchived,
            inStock: !isArchived && Boolean(live.inStock) && Number(live.stock) > 0,
          };
        }
        if (synced) {
          return {
            ...synced,
            inStock:
              synced.available !== false &&
              Boolean(synced.inStock) &&
              Number(synced.stock) > 0,
          };
        }
        return {
          id: pid,
          name: `Unavailable Item #${pid}`,
          brand: 'AUREXA',
          category: 'Archived',
          price: 0,
          originalPrice: 0,
          stock: 0,
          inStock: false,
          available: false,
          image: '/images/hero-obsidian.jpg',
          colors: ['#17191f'],
        };
      })
      .filter(Boolean);
  }, [wishlist, productsMap, syncedWishlistItems]);

  const clearLocalSessionCartState = useCallback(() => {
    dirtyWhileAuthedRef.current = false;
    setRawCart([]);
    setSavedForLater([]);
    setWishlist([]);
    setSyncedWishlistItems([]);
    setAppliedPromo(null);
    setDeliveryOption('standard');
    setLocalCartOwner('guest');
    setLocalWishlistOwner('guest');
    try {
      localStorage.removeItem('aurexa_cart');
      localStorage.removeItem('aurexa_saved_later');
      localStorage.removeItem('aurexa_wishlist');
      localStorage.removeItem('aurexa_applied_promo');
    } catch {
      // ignore
    }
  }, []);

  // Flush any pending unsaved cart edits to server right before token is cleared on logout
  useEffect(() => {
    const handleBeforeLogout = () => {
      if (user?.id && dirtyWhileAuthedRef.current && !syncingFromServerRef.current) {
        dirtyWhileAuthedRef.current = false;
        saveSyncedCart({
          cart: rawCartRef.current,
          savedForLater: savedForLaterRef.current,
        }).catch(() => {});
      }
    };
    window.addEventListener('aurexa:before-logout', handleBeforeLogout);
    return () => window.removeEventListener('aurexa:before-logout', handleBeforeLogout);
  }, [user?.id]);

  useEffect(() => {
    if (loadingAuth) return;

    const currentUserId = user?.id ? String(user.id) : null;
    const prevUserId = prevUserIdRef.current;

    // Case 1: Unauthenticated (Guest or just logged out / session expired)
    if (!currentUserId) {
      const localOwner = getLocalCartOwner();
      const wlOwner = getLocalWishlistOwner();
      if (prevUserId || localOwner !== 'guest' || wlOwner !== 'guest') {
        // Previous session belonged to an authenticated user -> wipe local cart & wishlist to prevent cross-account leakage
        clearLocalSessionCartState();
      } else {
        setLocalCartOwner('guest');
        setLocalWishlistOwner('guest');
      }
      prevUserIdRef.current = null;
      return;
    }

    // Case 2: Authenticated user active (Initial load, Guest -> Customer login, or Customer A -> Customer B switch)
    if (prevUserId !== currentUserId) {
      const localOwner = getLocalCartOwner();
      const wlOwner = getLocalWishlistOwner();
      // Only merge local items if they belonged to a guest session or this exact same customer ID
      const canMergeLocal =
        (localOwner === 'guest' && !prevUserId) || localOwner === currentUserId;
      const canMergeWishlist =
        (wlOwner === 'guest' && !prevUserId) || wlOwner === currentUserId;

      const snapshotCart = canMergeLocal ? rawCartRef.current : [];
      const snapshotSaved = canMergeLocal ? savedForLaterRef.current : [];
      const snapshotWishlist = canMergeWishlist ? wishlistRef.current : [];

      if (!canMergeLocal) {
        // Immediately drop another user's local items before async fetch resolves
        setRawCart([]);
        setSavedForLater([]);
        setAppliedPromo(null);
      }
      if (!canMergeWishlist) {
        setWishlist([]);
        setSyncedWishlistItems([]);
      }

      prevUserIdRef.current = currentUserId;
      setLocalCartOwner(currentUserId);
      setLocalWishlistOwner(currentUserId);
      syncingFromServerRef.current = true;

      const wishlistSyncPromise =
        canMergeWishlist && snapshotWishlist.length > 0
          ? syncWishlistBulk(snapshotWishlist, 'merge')
          : fetchSyncedWishlist();

      Promise.all([
        fetchSyncedCart().catch(() => null),
        wishlistSyncPromise.catch(() => null),
      ])
        .then(([res, wlRes]) => {
          if (prevUserIdRef.current !== currentUserId) return;

          if (res) {
            const serverCart = Array.isArray(res?.cart) ? res.cart : [];
            const serverSaved = Array.isArray(res?.savedForLater) ? res.savedForLater : [];

            const mergedCart = mergeCartLists(serverCart, snapshotCart, productsMap);
            const mergedSaved = mergeCartLists(serverSaved, snapshotSaved, productsMap);

            setRawCart(mergedCart);
            setSavedForLater(mergedSaved);
            setLocalCartOwner(currentUserId);

            if (canMergeLocal && (snapshotCart.length > 0 || snapshotSaved.length > 0)) {
              saveSyncedCart({ cart: mergedCart, savedForLater: mergedSaved }).catch(() => {});
            }
          }

          if (wlRes && Array.isArray(wlRes.productIds)) {
            setWishlist(wlRes.productIds.map((id) => Number(id)));
            setSyncedWishlistItems(Array.isArray(wlRes.items) ? wlRes.items : []);
            setLocalWishlistOwner(currentUserId);
          }
        })
        .finally(() => {
          syncingFromServerRef.current = false;
        });
    }
  }, [user?.id, loadingAuth, clearLocalSessionCartState, productsMap]);

  // Debounced background push to authenticated customer's server cart
  useEffect(() => {
    if (!user?.id || loadingAuth || syncingFromServerRef.current) return;
    if (getLocalCartOwner() !== String(user.id)) return;

    dirtyWhileAuthedRef.current = true;
    const timer = setTimeout(() => {
      dirtyWhileAuthedRef.current = false;
      saveSyncedCart({ cart: rawCart, savedForLater }).catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [rawCart, savedForLater, user?.id, loadingAuth]);

  // Helper: compute remaining stock available for a specific variant accounting for other variants of same SKU
  const getAvailableForVariant = useCallback(
    (itemsList, productId, targetVariantKey, totalStock) => {
      if (totalStock === undefined || totalStock === null) return 99;
      const otherVariantsQty = itemsList
        .filter((i) => Number(i.id) === Number(productId) && i.variantKey !== targetVariantKey)
        .reduce((sum, i) => sum + sanitizeQty(i.quantity, 1), 0);
      return Math.max(0, Number(totalStock) - otherVariantsQty);
    },
    []
  );

  // ==================== CART MUTATIONS ====================
  const addToCart = useCallback(
    (product, quantity = 1, selectedColor = null, selectedVariations = {}) => {
      if (!product || !product.id) return false;
      const cleanQty = sanitizeQty(quantity, 1);
      const liveProd = productsMap.get(Number(product.id)) || product;
      const totalStock = liveProd.stock !== undefined ? Number(liveProd.stock) : 99;

      if (totalStock <= 0 || liveProd.inStock === false) {
        onNotify?.(`"${liveProd.name}" is currently out of stock`, 'info');
        return false;
      }

      const color = selectedColor || liveProd.colors?.[0] || product.colors?.[0] || '#17191f';
      const variantKey = buildVariantKey(liveProd.id, color, selectedVariations);

      let outcome = 'added';
      let cappedAt = totalStock;

      setRawCart((prev) => {
        const availableForThis = getAvailableForVariant(prev, liveProd.id, variantKey, totalStock);
        const idx = prev.findIndex(
          (item) =>
            (item.variantKey ||
              buildVariantKey(item.id, item.selectedColor, item.selectedVariations)) === variantKey
        );

        const existingQty = idx > -1 ? sanitizeQty(prev[idx].quantity, 1) : 0;
        if (availableForThis <= existingQty) {
          outcome = 'maxed';
          cappedAt = totalStock;
          return prev;
        }

        const nextQty = Math.min(availableForThis, existingQty + cleanQty);
        if (nextQty < existingQty + cleanQty) {
          outcome = 'capped';
          cappedAt = nextQty;
        }

        if (idx > -1) {
          const updated = [...prev];
          updated[idx] = {
            ...updated[idx],
            ...liveProd,
            image: product.image || updated[idx].image || liveProd.image,
            selectedColor: color,
            selectedVariations,
            variantKey,
            quantity: nextQty,
          };
          return updated;
        }

        return [
          ...prev,
          {
            ...liveProd,
            image: product.image || liveProd.image,
            quantity: nextQty,
            selectedColor: color,
            selectedVariations,
            variantKey,
          },
        ];
      });

      if (outcome === 'maxed') {
        onNotify?.(
          `Maximum available stock (${cappedAt}) of "${liveProd.name}" is already in your cart`,
          'info'
        );
        return false;
      }
      if (outcome === 'capped') {
        onNotify?.(
          `Added "${liveProd.name}" — capped at available stock (${cappedAt})`,
          'info'
        );
        return true;
      }

      onNotify?.(`Added "${liveProd.name}" to cart`);
      return true;
    },
    [productsMap, getAvailableForVariant, onNotify]
  );

  const updateCartQty = useCallback(
    (productId, selectedColor, delta, variantKey = null) => {
      const numDelta = Number(delta);
      if (!Number.isFinite(numDelta) || numDelta === 0) return;

      let hitMax = null;

      setRawCart((prev) =>
        prev.map((item) => {
          const itemKey =
            item.variantKey ||
            buildVariantKey(item.id, item.selectedColor, item.selectedVariations);
          const matches = variantKey
            ? itemKey === variantKey
            : item.id === productId && item.selectedColor === selectedColor;

          if (!matches) return item;

          const liveProd = productsMap.get(Number(item.id)) || item;
          const totalStock = liveProd.stock !== undefined ? Number(liveProd.stock) : 99;
          const maxForVariant = getAvailableForVariant(prev, item.id, itemKey, totalStock);
          const currentQty = sanitizeQty(item.quantity, 1);
          const desired = currentQty + Math.trunc(numDelta);

          if (desired < 1) {
            return { ...item, variantKey: itemKey, quantity: 1 };
          }
          if (numDelta > 0 && desired > maxForVariant) {
            const clamped = maxForVariant >= 1 ? maxForVariant : currentQty;
            hitMax = { name: liveProd.name, max: totalStock };
            return { ...item, variantKey: itemKey, quantity: clamped };
          }
          return { ...item, variantKey: itemKey, quantity: desired };
        })
      );

      if (hitMax) {
        onNotify?.(`Only ${hitMax.max} unit(s) of "${hitMax.name}" available in stock`, 'info');
      }
    },
    [productsMap, getAvailableForVariant, onNotify]
  );

  const setCartItemQuantity = useCallback(
    (variantKey, rawQuantity) => {
      const parsed = Number(rawQuantity);
      if (!Number.isFinite(parsed) || parsed < 1) {
        onNotify?.('Quantity must be at least 1', 'info');
        return;
      }
      const cleanQty = Math.floor(parsed);
      let cappedNotice = null;

      setRawCart((prev) =>
        prev.map((item) => {
          const itemKey =
            item.variantKey ||
            buildVariantKey(item.id, item.selectedColor, item.selectedVariations);
          if (itemKey !== variantKey) return item;

          const liveProd = productsMap.get(Number(item.id)) || item;
          const totalStock = liveProd.stock !== undefined ? Number(liveProd.stock) : 99;
          const available = getAvailableForVariant(prev, item.id, itemKey, totalStock);
          const maxForVariant = Math.max(1, available);

          if (cleanQty > available) {
            cappedNotice = {
              name: liveProd.name,
              max: available >= 1 ? available : totalStock,
            };
            return { ...item, variantKey: itemKey, quantity: maxForVariant };
          }
          return { ...item, variantKey: itemKey, quantity: cleanQty };
        })
      );

      if (cappedNotice) {
        onNotify?.(
          `Quantity adjusted to maximum available stock (${cappedNotice.max}) for "${cappedNotice.name}"`,
          'info'
        );
      }
    },
    [productsMap, getAvailableForVariant, onNotify]
  );

  const removeFromCart = useCallback(
    (productId, selectedColor, variantKey = null) => {
      let removedName = '';
      setRawCart((prev) =>
        prev.filter((item) => {
          const itemKey =
            item.variantKey ||
            buildVariantKey(item.id, item.selectedColor, item.selectedVariations);
          const matches = variantKey
            ? itemKey === variantKey
            : item.id === productId && item.selectedColor === selectedColor;
          if (matches) removedName = item.name;
          return !matches;
        })
      );
      if (removedName) {
        onNotify?.(`Removed "${removedName}" from cart`, 'info');
      }
    },
    [onNotify]
  );

  const clearCart = useCallback(() => {
    dirtyWhileAuthedRef.current = false;
    setRawCart([]);
    setAppliedPromo(null);
    setDeliveryOption('standard');
    if (user?.id) {
      saveSyncedCart({ cart: [], savedForLater: savedForLaterRef.current }).catch(() => {});
    }
  }, [user?.id]);

  // Save for Later & Wishlist actions
  const saveForLater = useCallback(
    (item) => {
      if (!item) return;
      const itemKey =
        item.variantKey || buildVariantKey(item.id, item.selectedColor, item.selectedVariations);

      setRawCart((prev) =>
        prev.filter(
          (c) =>
            (c.variantKey || buildVariantKey(c.id, c.selectedColor, c.selectedVariations)) !==
            itemKey
        )
      );

      setSavedForLater((prev) => {
        const exists = prev.some(
          (s) =>
            (s.variantKey || buildVariantKey(s.id, s.selectedColor, s.selectedVariations)) ===
            itemKey
        );
        if (exists) return prev;
        return [{ ...item, variantKey: itemKey }, ...prev];
      });

      onNotify?.(`Saved "${item.name}" for later`, 'info');
    },
    [onNotify]
  );

  const moveToCartFromSaved = useCallback(
    (savedItem) => {
      if (!savedItem) return;
      const added = addToCart(
        savedItem,
        savedItem.quantity || 1,
        savedItem.selectedColor,
        savedItem.selectedVariations || {}
      );
      if (added) {
        const itemKey =
          savedItem.variantKey ||
          buildVariantKey(savedItem.id, savedItem.selectedColor, savedItem.selectedVariations);
        setSavedForLater((prev) =>
          prev.filter(
            (s) =>
              (s.variantKey || buildVariantKey(s.id, s.selectedColor, s.selectedVariations)) !==
              itemKey
          )
        );
      }
    },
    [addToCart]
  );

  const removeSavedForLater = useCallback((variantKey) => {
    setSavedForLater((prev) =>
      prev.filter(
        (s) =>
          (s.variantKey || buildVariantKey(s.id, s.selectedColor, s.selectedVariations)) !==
          variantKey
      )
    );
  }, []);

  const toggleWishlist = useCallback(
    (product) => {
      if (!product || product.id === undefined) return;
      const pid = Number(product.id);
      let removing = false;

      setWishlist((prev) => {
        const exists = prev.some((id) => Number(id) === pid);
        removing = exists;
        onNotify?.(
          exists
            ? `Removed "${product.name}" from wishlist`
            : `Saved "${product.name}" to wishlist`,
          exists ? 'info' : 'success'
        );
        return exists ? prev.filter((id) => Number(id) !== pid) : [pid, ...prev];
      });

      if (user?.id) {
        const reqPromise = removing
          ? removeSyncedWishlistItem(pid)
          : addSyncedWishlistItem(pid, product);
        reqPromise
          .then((wlRes) => {
            if (wlRes && Array.isArray(wlRes.productIds)) {
              setWishlist(wlRes.productIds.map((id) => Number(id)));
              setSyncedWishlistItems(Array.isArray(wlRes.items) ? wlRes.items : []);
            }
          })
          .catch(() => {});
      }
    },
    [onNotify, user?.id]
  );

  const removeFromWishlist = useCallback(
    (productId, productName = 'Item') => {
      const pid = Number(productId);
      setWishlist((prev) => prev.filter((id) => Number(id) !== pid));
      setSyncedWishlistItems((prev) => prev.filter((it) => Number(it.id) !== pid));
      onNotify?.(`Removed "${productName}" from wishlist`, 'info');

      if (user?.id) {
        removeSyncedWishlistItem(pid)
          .then((wlRes) => {
            if (wlRes && Array.isArray(wlRes.productIds)) {
              setWishlist(wlRes.productIds.map((id) => Number(id)));
              setSyncedWishlistItems(Array.isArray(wlRes.items) ? wlRes.items : []);
            }
          })
          .catch(() => {});
      }
    },
    [onNotify, user?.id]
  );

  const moveWishlistToCart = useCallback(
    (item) => {
      if (!item) return false;
      if (item.available === false || !item.inStock || Number(item.stock) <= 0) {
        onNotify?.(`"${item.name}" is currently unavailable to add to cart`, 'info');
        return false;
      }
      const added = addToCart(item, 1, item.colors?.[0] || '#17191f', {});
      if (added) {
        const pid = Number(item.id);
        setWishlist((prev) => prev.filter((id) => Number(id) !== pid));
        setSyncedWishlistItems((prev) => prev.filter((it) => Number(it.id) !== pid));
        if (user?.id) {
          removeSyncedWishlistItem(pid).catch(() => {});
        }
      }
      return added;
    },
    [addToCart, onNotify, user?.id]
  );

  const refreshWishlist = useCallback(async () => {
    if (!user?.id) return;
    try {
      const wlRes = await fetchSyncedWishlist();
      if (wlRes && Array.isArray(wlRes.productIds)) {
        setWishlist(wlRes.productIds.map((id) => Number(id)));
        setSyncedWishlistItems(Array.isArray(wlRes.items) ? wlRes.items : []);
      }
    } catch {
      // ignore
    }
  }, [user?.id]);

  // ==================== DYNAMIC PRICE CALCULATIONS ====================
  const currencySymbol = siteSettings?.currency_symbol || '$';
  const freeShippingThreshold =
    siteSettings?.free_shipping_threshold !== undefined
      ? Number(siteSettings.free_shipping_threshold)
      : 150;
  const standardShippingFee =
    siteSettings?.standard_shipping_fee !== undefined
      ? Number(siteSettings.standard_shipping_fee)
      : 12;
  const expressShippingFee =
    siteSettings?.express_shipping_fee !== undefined
      ? Number(siteSettings.express_shipping_fee)
      : 24;
  const taxRatePercent =
    siteSettings?.tax_rate_percent !== undefined
      ? Math.max(0, Number(siteSettings.tax_rate_percent) || 0)
      : 0;

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + sanitizeQty(item.quantity, 1), 0),
    [cart]
  );

  // Sum of regular (original) prices before any sale markdowns
  const originalSubtotal = useMemo(() => {
    const raw = cart.reduce((sum, item) => {
      const unitSale = Number(item.price) || 0;
      const unitOrig = Math.max(unitSale, Number(item.originalPrice) || unitSale);
      return sum + unitOrig * sanitizeQty(item.quantity, 1);
    }, 0);
    return Math.round(raw * 100) / 100;
  }, [cart]);

  // Sum of current catalog sale prices (before coupon)
  const cartSubtotal = useMemo(() => {
    const raw = cart.reduce(
      (sum, item) => sum + (Number(item.price) || 0) * sanitizeQty(item.quantity, 1),
      0
    );
    return Math.round(raw * 100) / 100;
  }, [cart]);

  const productDiscountAmount = useMemo(
    () => Math.max(0, Math.round((originalSubtotal - cartSubtotal) * 100) / 100),
    [originalSubtotal, cartSubtotal]
  );

  const getCartSkuQty = useCallback(
    (productId) =>
      cart
        .filter((i) => Number(i.id) === Number(productId))
        .reduce((sum, i) => sum + sanitizeQty(i.quantity, 1), 0),
    [cart]
  );

  // Automatically drop coupon if cart becomes empty or falls below coupon minimum order
  useEffect(() => {
    if (!appliedPromo) return;
    if (cart.length === 0) {
      setAppliedPromo(null);
      return;
    }
    const minReq = Number(appliedPromo.minOrder || 0);
    if (minReq > 0 && cartSubtotal < minReq) {
      const droppedCode = appliedPromo.code;
      setAppliedPromo(null);
      onNotify?.(
        `Coupon ${droppedCode} removed — minimum order of ${currencySymbol}${minReq.toFixed(0)} required`,
        'info'
      );
    }
  }, [cart.length, cartSubtotal, appliedPromo, currencySymbol, onNotify]);

  const couponDiscountAmount = useMemo(() => {
    if (!appliedPromo || cartSubtotal <= 0) return 0;
    if (appliedPromo.discountType === 'fixed') {
      const fixedVal = Number(appliedPromo.discountValue || 0);
      return Math.min(cartSubtotal, Math.round(fixedVal * 100) / 100);
    }
    const rate =
      appliedPromo.discountRate !== undefined
        ? Number(appliedPromo.discountRate)
        : Number(appliedPromo.discountValue ?? appliedPromo.discountPercent ?? 0) / 100;
    let raw = cartSubtotal * rate;
    const maxCap = Number(appliedPromo.maxDiscount || 0);
    if (maxCap > 0 && raw > maxCap) {
      raw = maxCap;
    }
    return Math.min(cartSubtotal, Math.round(raw * 100) / 100);
  }, [appliedPromo, cartSubtotal]);

  const totalDiscountAmount = useMemo(
    () => Math.round((productDiscountAmount + couponDiscountAmount) * 100) / 100,
    [productDiscountAmount, couponDiscountAmount]
  );

  const discountedSubtotal = useMemo(
    () => Math.max(0, Math.round((cartSubtotal - couponDiscountAmount) * 100) / 100),
    [cartSubtotal, couponDiscountAmount]
  );

  const standardDeliveryCharge = useMemo(() => {
    if (cart.length === 0 || discountedSubtotal === 0) return 0;
    return discountedSubtotal >= freeShippingThreshold ? 0 : standardShippingFee;
  }, [cart.length, discountedSubtotal, freeShippingThreshold, standardShippingFee]);

  const expressDeliveryCharge = useMemo(() => {
    if (cart.length === 0 || discountedSubtotal === 0) return 0;
    return discountedSubtotal >= freeShippingThreshold ? standardShippingFee : expressShippingFee;
  }, [
    cart.length,
    discountedSubtotal,
    freeShippingThreshold,
    standardShippingFee,
    expressShippingFee,
  ]);

  const deliveryCharges = useMemo(
    () => (deliveryOption === 'express' ? expressDeliveryCharge : standardDeliveryCharge),
    [deliveryOption, expressDeliveryCharge, standardDeliveryCharge]
  );

  const taxAmount = useMemo(() => {
    if (cart.length === 0 || taxRatePercent <= 0) return 0;
    return Math.round(((discountedSubtotal * taxRatePercent) / 100) * 100) / 100;
  }, [cart.length, discountedSubtotal, taxRatePercent]);

  const finalPayableTotal = useMemo(
    () => Math.max(0, Math.round((discountedSubtotal + deliveryCharges + taxAmount) * 100) / 100),
    [discountedSubtotal, deliveryCharges, taxAmount]
  );

  // ==================== COUPON & CHECKOUT VALIDATION ====================
  const applyCoupon = useCallback(
    async (codeInput) => {
      const cleanCode = String(codeInput || '').trim().toUpperCase();
      if (!cleanCode) {
        return { ok: false, error: 'Please enter a coupon code' };
      }
      if (cart.length === 0) {
        return { ok: false, error: 'Add products to your cart before applying a coupon' };
      }
      try {
        const res = await validatePromoCode(cleanCode, cartSubtotal);
        setAppliedPromo(res);
        const label =
          res.discountType === 'fixed'
            ? `${currencySymbol}${Number(res.discountValue).toFixed(2)} OFF`
            : `${res.discountValue ?? res.discountPercent}% OFF`;
        onNotify?.(`Coupon ${res.code} applied (${label})!`);
        return { ok: true, promo: res };
      } catch (err) {
        const message = err.message || 'Invalid or expired coupon code';
        return { ok: false, error: message };
      }
    },
    [cart.length, cartSubtotal, currencySymbol, onNotify]
  );

  const removeCoupon = useCallback(() => {
    if (appliedPromo) {
      const prevCode = appliedPromo.code;
      setAppliedPromo(null);
      onNotify?.(`Coupon ${prevCode} removed`, 'info');
    }
  }, [appliedPromo, onNotify]);

  const validateCartForCheckout = useCallback(async () => {
    if (cart.length === 0) {
      return { valid: false, issues: ['Your cart is empty'] };
    }

    const localIssues = [];
    // Group quantities per SKU across all variations
    const skuTotals = new Map();
    for (const item of cart) {
      if (!item.inStock || (item.stock !== undefined && item.stock <= 0)) {
        localIssues.push(`"${item.name}" is out of stock. Please remove or save it for later.`);
      }
      const q = sanitizeQty(item.quantity, 1);
      skuTotals.set(Number(item.id), (skuTotals.get(Number(item.id)) || 0) + q);
    }

    for (const [skuId, totalRequested] of skuTotals.entries()) {
      const live = productsMap.get(skuId);
      if (live && live.stock !== undefined && totalRequested > Number(live.stock)) {
        localIssues.push(
          `Total quantity (${totalRequested}) for "${live.name}" exceeds available stock (${live.stock}).`
        );
      }
    }

    if (localIssues.length > 0) {
      return { valid: false, issues: localIssues };
    }

    if (!backendConnected) {
      return { valid: true, issues: [] };
    }

    try {
      const res = await validateCartWithBackend(cart);
      const nextItems = Array.isArray(res?.items) ? res.items : cart;
      if (Array.isArray(res?.items)) {
        setRawCart(res.items);
      }
      if (!res.valid || res.priceChanged) {
        await onRefreshProducts?.();
        return {
          valid: false,
          issues: res.issues || ['Some cart items changed price or availability'],
        };
      }

      if (appliedPromo?.code) {
        const verifiedSubtotal =
          Math.round(
            nextItems.reduce(
              (sum, it) => sum + (Number(it.price) || 0) * sanitizeQty(it.quantity, 1),
              0
            ) * 100
          ) / 100;
        try {
          const freshPromo = await validatePromoCode(appliedPromo.code, verifiedSubtotal);
          setAppliedPromo(freshPromo);
        } catch (promoErr) {
          const droppedCode = appliedPromo.code;
          setAppliedPromo(null);
          return {
            valid: false,
            issues: [
              promoErr.message ||
                `Coupon "${droppedCode}" is no longer valid and has been removed. Please review your updated total.`,
            ],
          };
        }
      }

      return { valid: true, issues: [] };
    } catch {
      // If backend validation endpoint is temporarily unreachable, allow local validated state
      return { valid: true, issues: [] };
    }
  }, [cart, productsMap, backendConnected, appliedPromo, onRefreshProducts]);

  return (
    <CartContext.Provider
      value={{
        cart,
        savedForLater,
        wishlist,
        wishlistItems,
        appliedPromo,
        setAppliedPromo,
        applyCoupon,
        removeCoupon,
        isCartOpen,
        setIsCartOpen,
        addToCart,
        removeFromCart,
        updateCartQty,
        setCartItemQuantity,
        clearCart,
        saveForLater,
        moveToCartFromSaved,
        removeSavedForLater,
        toggleWishlist,
        removeFromWishlist,
        moveWishlistToCart,
        refreshWishlist,
        getCartSkuQty,
        validateCartForCheckout,
        deliveryOption,
        setDeliveryOption,
        standardDeliveryCharge,
        expressDeliveryCharge,
        standardShippingFee,
        expressShippingFee,
        // Dynamic calculated totals
        cartCount,
        originalSubtotal,
        productDiscountAmount,
        cartSubtotal,
        couponDiscountAmount,
        totalDiscountAmount,
        discountedSubtotal,
        deliveryCharges,
        taxRatePercent,
        taxAmount,
        finalPayableTotal,
        freeShippingThreshold,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCartContext() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCartContext must be used within CartProvider');
  return ctx;
}
