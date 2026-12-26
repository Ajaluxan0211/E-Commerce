import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { adminFetchStats } from '../../shared/api/api';
import { useStore } from '../../shared/contexts/StoreContext';

const READ_STORAGE_KEY = 'aurexa_admin_read_alerts';

function loadReadSet() {
  try {
    const raw = sessionStorage.getItem(READ_STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveReadSet(setObj) {
  try {
    sessionStorage.setItem(READ_STORAGE_KEY, JSON.stringify(Array.from(setObj)));
  } catch {
    // ignore storage errors
  }
}

export function useAdminNotifications() {
  const location = useLocation();
  const { isAdmin } = useStore();

  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [readIds, setReadIds] = useState(() => loadReadSet());
  const lastFetchedAtRef = useRef(0);

  const refreshNotifications = useCallback(
    async ({ silent = false } = {}) => {
      if (!isAdmin) return;
      if (!silent) setLoading(true);
      setError('');
      try {
        const stats = await adminFetchStats('30d');
        setSnapshot(stats || null);
        lastFetchedAtRef.current = Date.now();
      } catch (err) {
        setError(err.message || 'Unable to load admin notifications');
      } finally {
        setLoading(false);
      }
    },
    [isAdmin]
  );

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  // Refresh quietly when navigating between admin sections if older than 20s
  useEffect(() => {
    if (!isAdmin) return;
    if (Date.now() - lastFetchedAtRef.current > 20000) {
      refreshNotifications({ silent: true });
    }
  }, [location.pathname, isAdmin, refreshNotifications]);

  const notifications = useMemo(() => {
    if (!snapshot) return [];
    const items = [];

    const pendingVer = Number(snapshot?.orders?.pendingVerification || 0);
    if (pendingVer > 0) {
      items.push({
        id: `pending-orders-${pendingVer}`,
        category: 'Orders',
        severity: 'warning',
        title: `${pendingVer} order${pendingVer === 1 ? '' : 's'} awaiting verification`,
        description: 'Verify payment details and approve warehouse dispatch.',
        to: '/admin/orders',
      });
    }

    const outOfStock = Number(snapshot?.products?.outOfStockCount || 0);
    if (outOfStock > 0) {
      items.push({
        id: `oos-skus-${outOfStock}`,
        category: 'Inventory',
        severity: 'critical',
        title: `${outOfStock} product SKU${outOfStock === 1 ? '' : 's'} out of stock`,
        description: 'Restock depleted items in Inventory Management.',
        to: '/admin/inventory',
      });
    }

    const lowStock = Number(snapshot?.products?.lowStockCount || 0);
    const threshold = Number(snapshot?.lowStockThreshold || 10);
    if (lowStock > 0) {
      items.push({
        id: `low-stock-${lowStock}-${threshold}`,
        category: 'Inventory',
        severity: 'warning',
        title: `${lowStock} SKU${lowStock === 1 ? '' : 's'} at or below low-stock threshold`,
        description: `Configured alert threshold: ≤ ${threshold} units remaining.`,
        to: '/admin/inventory',
      });
    }

    const openTickets = Number(snapshot?.support?.openTickets || 0);
    if (openTickets > 0) {
      items.push({
        id: `open-tickets-${openTickets}`,
        category: 'Support',
        severity: 'info',
        title: `${openTickets} open customer support ticket${openTickets === 1 ? '' : 's'}`,
        description: 'Review and reply to pending customer inquiries.',
        to: '/admin/customers',
      });
    }

    return items.map((item) => ({
      ...item,
      unread: !readIds.has(item.id),
    }));
  }, [snapshot, readIds]);

  const badges = useMemo(() => {
    const pendingOrders = Number(snapshot?.orders?.pendingVerification || 0);
    const stockAlerts =
      Number(snapshot?.products?.outOfStockCount || 0) +
      Number(snapshot?.products?.lowStockCount || 0);
    const openTickets = Number(snapshot?.support?.openTickets || 0);
    const totalReviews = Number(snapshot?.support?.totalReviews || 0);
    return {
      pendingOrders,
      stockAlerts,
      openTickets,
      totalReviews,
    };
  }, [snapshot]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => n.unread).length,
    [notifications]
  );

  const markAsRead = useCallback((id) => {
    setReadIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      saveReadSet(next);
      return next;
    });
  }, []);

  const markAllRead = useCallback(() => {
    setReadIds((prev) => {
      const next = new Set(prev);
      notifications.forEach((n) => next.add(n.id));
      saveReadSet(next);
      return next;
    });
  }, [notifications]);

  return {
    notifications,
    unreadCount,
    badges,
    loading,
    error,
    refreshNotifications,
    markAsRead,
    markAllRead,
  };
}
