import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import CustomerLayout from './customer/layouts/CustomerLayout';
import AdminRoute from './shared/components/AdminRoute';
import ProtectedRoute from './shared/components/ProtectedRoute';

// Customer Pages (Home eager; secondary routes code-split for fast initial load)
import Home from './customer/pages/Home';
const Shop = lazy(() => import('./customer/pages/Shop'));
const ProductDetails = lazy(() => import('./customer/pages/ProductDetails'));
const Cart = lazy(() => import('./customer/pages/Cart'));
const Checkout = lazy(() => import('./customer/pages/Checkout'));
const Login = lazy(() => import('./customer/pages/Login'));
const Register = lazy(() => import('./customer/pages/Register'));
const ForgotPassword = lazy(() => import('./customer/pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./customer/pages/ResetPassword'));
const TrackOrder = lazy(() => import('./customer/pages/TrackOrder'));

// Lazy-loaded Protected Customer Account Portal
const AccountLayout = lazy(() => import('./customer/layouts/AccountLayout'));
const AccountDashboard = lazy(() => import('./customer/pages/account/AccountDashboard'));
const AccountProfile = lazy(() => import('./customer/pages/account/AccountProfile'));
const AccountOrders = lazy(() => import('./customer/pages/account/AccountOrders'));
const AccountOrderDetails = lazy(() => import('./customer/pages/account/AccountOrderDetails'));
const AccountWishlist = lazy(() => import('./customer/pages/account/AccountWishlist'));
const AccountAddresses = lazy(() => import('./customer/pages/account/AccountAddresses'));
const AccountPassword = lazy(() => import('./customer/pages/account/AccountPassword'));
const OrderTrackingView = lazy(() => import('./customer/components/OrderTrackingView'));

// Lazy-loaded Separate Admin Dashboard Module
const AdminLogin = lazy(() => import('./admin/pages/AdminLogin'));
const AdminLayout = lazy(() => import('./admin/layouts/AdminLayout'));
const Dashboard = lazy(() => import('./admin/pages/Dashboard'));
const Products = lazy(() => import('./admin/pages/Products'));
const Categories = lazy(() => import('./admin/pages/Categories'));
const Orders = lazy(() => import('./admin/pages/Orders'));
const Customers = lazy(() => import('./admin/pages/Customers'));
const Inventory = lazy(() => import('./admin/pages/Inventory'));
const Coupons = lazy(() => import('./admin/pages/Coupons'));
const Reviews = lazy(() => import('./admin/pages/Reviews'));
const Reports = lazy(() => import('./admin/pages/Reports'));
const Settings = lazy(() => import('./admin/pages/Settings'));

export default function AppRoutes() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#040b18] flex items-center justify-center text-sm text-slate-400">
          Loading...
        </div>
      }
    >
      <Routes>
        {/* Separate Customer Interface */}
        <Route element={<CustomerLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/product/:id" element={<ProductDetails />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/track-order" element={<TrackOrder />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* Protected Customer-Authenticated Routes */}
          <Route element={<ProtectedRoute />}>
            <Route path="/checkout" element={<Checkout />} />

            {/* Dedicated Customer Account Portal */}
            <Route element={<AccountLayout />}>
              <Route path="/account" element={<AccountDashboard />} />
              <Route path="/account/profile" element={<AccountProfile />} />
              <Route path="/account/orders" element={<AccountOrders />} />
              <Route path="/account/orders/:orderRef" element={<AccountOrderDetails />} />
              <Route path="/account/wishlist" element={<AccountWishlist />} />
              <Route path="/account/addresses" element={<AccountAddresses />} />
              <Route path="/account/tracking" element={<OrderTrackingView embedded />} />
              <Route path="/account/password" element={<AccountPassword />} />
              {/* Backward-compatible /profile route inside AccountLayout */}
              <Route path="/profile" element={<AccountProfile />} />
            </Route>
          </Route>
        </Route>

        {/* Separate Admin Login (Accessible via URL /admin/login, hidden from Customer UI) */}
        <Route path="/admin/login" element={<AdminLogin />} />

        {/* Protected Admin-Only Module */}
        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="dashboard" element={<Navigate to="/admin" replace />} />
            <Route path="products" element={<Products />} />
            <Route path="categories" element={<Categories />} />
            <Route path="orders" element={<Orders />} />
            <Route path="customers" element={<Customers />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="coupons" element={<Coupons />} />
            <Route path="reviews" element={<Reviews />} />
            <Route path="reports" element={<Reports />} />
            <Route path="settings" element={<Settings />} />
          </Route>
        </Route>

        {/* Catch-all fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
