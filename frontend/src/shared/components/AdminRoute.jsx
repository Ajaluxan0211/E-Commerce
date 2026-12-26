import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useStore } from '../contexts/StoreContext';

export default function AdminRoute() {
  const location = useLocation();
  const { loadingAuth, isAuthenticated, isAdmin } = useStore();

  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-[#040914] flex items-center justify-center text-sm text-slate-400">
        Verifying administrator authorization...
      </div>
    );
  }

  if (!isAuthenticated || !isAdmin) {
    return <Navigate to="/admin/login" state={{ from: location.pathname }} replace />;
  }

  return <Outlet />;
}
