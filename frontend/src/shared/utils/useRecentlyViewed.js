import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'aurexa_recently_viewed';
const MAX_RECENT = 8;

export function useRecentlyViewed(currentProduct) {
  const [recentIds, setRecentIds] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!currentProduct?.id) return;
    setRecentIds((prev) => {
      const filtered = prev.filter((id) => String(id) !== String(currentProduct.id));
      const updated = [currentProduct.id, ...filtered].slice(0, MAX_RECENT);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore storage quota errors
      }
      return updated;
    });
  }, [currentProduct?.id]);

  const clearRecentlyViewed = useCallback(() => {
    setRecentIds(currentProduct?.id ? [currentProduct.id] : []);
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(currentProduct?.id ? [currentProduct.id] : [])
      );
    } catch {
      // ignore
    }
  }, [currentProduct?.id]);

  return { recentIds, clearRecentlyViewed };
}
