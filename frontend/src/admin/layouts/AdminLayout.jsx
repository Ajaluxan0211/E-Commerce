import React, { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import AdminNavbar from '../components/AdminNavbar';
import { useAdminNotifications } from '../hooks/useAdminNotifications';

export default function AdminLayout() {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const {
    notifications,
    unreadCount,
    badges,
    loading: loadingNotifications,
    error: notificationsError,
    refreshNotifications,
    markAsRead,
    markAllRead,
  } = useAdminNotifications();

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-[#040914] text-slate-100 flex">
      <Sidebar mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} badges={badges} />

      <div className="flex-1 flex flex-col min-w-0">
        <AdminNavbar
          onToggleSidebar={() => setMobileOpen(true)}
          notifications={notifications}
          unreadCount={unreadCount}
          loadingNotifications={loadingNotifications}
          notificationsError={notificationsError}
          onRefreshNotifications={refreshNotifications}
          onMarkAsRead={markAsRead}
          onMarkAllRead={markAllRead}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
