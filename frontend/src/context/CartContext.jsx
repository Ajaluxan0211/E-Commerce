import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

const CartContext = createContext(null);

export function buildVariantKey(productId, color, variations = {}) {
  const size = variations?.size || '';
  const model = variations?.model || '';
  const storage = variations?.storage || '';
  return `${productId}::${color || ''}::${size}::${model}::${storage}`;
}

export function CartProvider({ children, onNotify }) {
  const [cart, setCart] = useState(() => {
    try {
      const saved = localStorage.getItem('aurexa_cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [wishlist, setWishlist] = useState(() => {
    try {
      const saved = localStorage.getItem('aurexa_wishlist');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [appliedPromo, setAppliedPromo] = useState(null);
  const [isCartOpen, setIsCartOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem('aurexa_cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem('aurexa_wishlist', JSON.stringify(wishlist));
  }, [wishlist]);

  const addToCart = useCallback(
    (product, quantity = 1, selectedColor = null, selectedVariations = {}) => {
      if (
        (product.stock !== undefined && product.stock <= 0) ||
        product.inStock === false
      ) {
        onNotify?.(`"${product.name}" is currently out of stock`, 'info');
        return;
      }

      const color = selectedColor || (product.colors && product.colors[0]) || '#17191f';
      const variantKey = buildVariantKey(product.id, color, selectedVariations);

      setCart((prev) => {
        const idx = prev.findIndex(
          (item) =>
            (item.variantKey || buildVariantKey(item.id, item.selectedColor, item.selectedVariations)) ===
            variantKey
        );
        if (idx > -1) {
          const updated = [...prev];
          const maxStock = product.stock ?? 99;
          updated[idx] = {
            ...updated[idx],
            quantity: Math.min(maxStock, updated[idx].quantity + quantity),
          };
          return updated;
        }
        return [
          ...prev,
          {
            ...product,
            quantity,
            selectedColor: color,
            selectedVariations,
            variantKey,
          },
        ];
      });
      onNotify?.(`Added "${product.name}" to cart`);
    },
    [onNotify]
  );

  const removeFromCart = useCallback((productId, selectedColor, variantKey = null) => {
    setCart((prev) =>
      prev.filter((item) => {
        if (variantKey && item.variantKey) return item.variantKey !== variantKey;
        return !(item.id === productId && item.selectedColor === selectedColor);
      })
    );
  }, []);

  const updateCartQty = useCallback((productId, selectedColor, delta, variantKey = null) => {
    setCart((prev) =>
      prev
        .map((item) => {
          const matches =
            variantKey && item.variantKey
              ? item.variantKey === variantKey
              : item.id === productId && item.selectedColor === selectedColor;
          if (matches) {
            const maxStock = item.stock ?? 99;
            return { ...item, quantity: Math.min(maxStock, item.quantity + delta) };
          }
          return item;
        })
        .filter((item) => item.quantity > 0)
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setAppliedPromo(null);
  }, []);

  const toggleWishlist = useCallback(
    (product) => {
      setWishlist((prev) => {
        const exists = prev.includes(product.id);
        onNotify?.(
          exists ? `Removed "${product.name}" from wishlist` : `Saved "${product.name}" to wishlist`,
          exists ? 'info' : 'success'
        );
        return exists ? prev.filter((id) => id !== product.id) : [...prev, product.id];
      });
    },
    [onNotify]
  );

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        cart,
        wishlist,
        appliedPromo,
        setAppliedPromo,
        isCartOpen,
        setIsCartOpen,
        addToCart,
        removeFromCart,
        updateCartQty,
        clearCart,
        toggleWishlist,
        cartCount,
        cartSubtotal,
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
