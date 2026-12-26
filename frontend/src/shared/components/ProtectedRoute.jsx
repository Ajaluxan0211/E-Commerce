import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useStore } from '../contexts/StoreContext';

export default function ProtectedRoute() {
  const location = useLocation();
  const { loadingAuth, isAuthenticated } = useStore();

  if (loadingAuth) {
    return (
      <div className="min-h-[70vh] pt-28 flex items-center justify-center text-sm text-slate-400">
        Verifying your customer session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        state={{
          from: `${location.pathname}${location.search}`,
          authRequired: true,
        }}
        replace
      />
    );
  }

  return <Outlet />;
}
