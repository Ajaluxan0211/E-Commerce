import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import CustomerLayout from '../layouts/CustomerLayout';
import AdminRoute from './AdminRoute';

// Customer Pages (Home eager; secondary routes code-split for fast initial load)
import Home from '../pages/Home';
const Shop = lazy(() => import('../pages/Shop'));
const ProductDetails = lazy(() => import('../pages/ProductDetails'));
const Cart = lazy(() => import('../pages/Cart'));
const Checkout = lazy(() => import('../pages/Checkout'));
const Login = lazy(() => import('../pages/Login'));
const Register = lazy(() => import('../pages/Register'));
const Profile = lazy(() => import('../pages/Profile'));
const TrackOrder = lazy(() => import('../pages/TrackOrder'));

// Lazy-loaded Separate Admin Interface
const AdminLogin = lazy(() => import('../admin/pages/AdminLogin'));
const AdminLayout = lazy(() => import('../admin/layouts/AdminLayout'));
const Dashboard = lazy(() => import('../admin/pages/Dashboard'));
const Products = lazy(() => import('../admin/pages/Products'));
const Categories = lazy(() => import('../admin/pages/Categories'));
const Orders = lazy(() => import('../admin/pages/Orders'));
const Customers = lazy(() => import('../admin/pages/Customers'));
const Reports = lazy(() => import('../admin/pages/Reports'));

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
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/track-order" element={<TrackOrder />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>

        {/* Separate Admin Login (Accessible via URL /admin/login, hidden from Customer UI) */}
        <Route path="/admin/login" element={<AdminLogin />} />

        {/* Protected Admin-Only Routes */}
        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="products" element={<Products />} />
            <Route path="categories" element={<Categories />} />
            <Route path="orders" element={<Orders />} />
            <Route path="customers" element={<Customers />} />
            <Route path="reports" element={<Reports />} />
          </Route>
        </Route>

        {/* Catch-all fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
