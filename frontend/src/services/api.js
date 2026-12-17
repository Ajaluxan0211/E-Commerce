const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function getAuthToken() {
  try {
    return localStorage.getItem('aurexa_token') || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      localStorage.setItem('aurexa_token', token);
    } else {
      localStorage.removeItem('aurexa_token');
    }
  } catch {
    // ignore storage errors
  }
}

async function apiRequest(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function resolveAssetUrl(url) {
  if (!url) return '/images/hero-obsidian.jpg';
  if (url.startsWith('/uploads/') && API_BASE_URL) {
    return `${API_BASE_URL}${url}`;
  }
  return url;
}

// Health & Public Settings
export const checkBackendHealth = () => apiRequest('/api/health');
export const fetchSiteSettings = () => apiRequest('/api/settings');

// Authentication & Customer Profile
export async function loginUser({ email, password }) {
  const data = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setAuthToken(data.token);
  return data;
}

export async function adminLoginUser({ email, password }) {
  const data = await apiRequest('/api/auth/admin/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setAuthToken(data.token);
  return data;
}

export async function registerUser(payload) {
  const data = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setAuthToken(data.token);
  return data;
}

export const fetchCurrentUser = () => apiRequest('/api/auth/me');

export const updateUserProfile = (payload) =>
  apiRequest('/api/auth/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

// Products & Categories (Public)
export function fetchProducts(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') params.append(k, v);
  });
  const qs = params.toString();
  return apiRequest(`/api/products${qs ? `?${qs}` : ''}`);
}

export const fetchProductById = (id) => apiRequest(`/api/products/${id}`);
export const fetchProductReviews = (id) => apiRequest(`/api/products/${id}/reviews`);
export const submitProductReview = (id, payload) =>
  apiRequest(`/api/products/${id}/reviews`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
export const fetchCategories = () => apiRequest('/api/categories');

// Orders & Payments (Customer)
export const submitOrder = (orderPayload) =>
  apiRequest('/api/orders', {
    method: 'POST',
    body: JSON.stringify(orderPayload),
  });

export const fetchMyOrders = () => apiRequest('/api/orders/my');
export const trackOrderByNumber = (orderNumber) =>
  apiRequest(`/api/orders/track/${encodeURIComponent(orderNumber.trim())}`);

// Promos, Newsletter & Support (Public)
export const fetchPublicPromos = () => apiRequest('/api/promos/public');
export const validatePromoCode = (code, subtotal) =>
  apiRequest('/api/promos/validate', {
    method: 'POST',
    body: JSON.stringify({ code, subtotal }),
  });

export const subscribeNewsletter = (email) =>
  apiRequest('/api/newsletter', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });

export const submitSupportTicket = (payload) =>
  apiRequest('/api/support', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

// ==========================================
// Admin Endpoints (Protected by requireAdmin)
// ==========================================
export const adminFetchStats = () => apiRequest('/api/admin/stats');
export const adminFetchReports = () => apiRequest('/api/admin/reports');

export const adminFetchUsers = () => apiRequest('/api/admin/users');
export const adminUpdateUser = (id, payload) =>
  apiRequest(`/api/admin/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
export const adminDeleteUser = (id) =>
  apiRequest(`/api/admin/users/${id}`, {
    method: 'DELETE',
  });

export const adminCreateProduct = (payload) =>
  apiRequest('/api/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
export const adminUpdateProduct = (id, payload) =>
  apiRequest(`/api/products/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
export const adminDeleteProduct = (id) =>
  apiRequest(`/api/products/${id}`, {
    method: 'DELETE',
  });

export const adminCreateCategory = (payload) =>
  apiRequest('/api/admin/categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
export const adminUpdateCategory = (id, payload) =>
  apiRequest(`/api/admin/categories/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
export const adminDeleteCategory = (id) =>
  apiRequest(`/api/admin/categories/${id}`, {
    method: 'DELETE',
  });

export async function adminUploadImage(file) {
  const formData = new FormData();
  formData.append('image', file);
  return apiRequest('/api/admin/upload', {
    method: 'POST',
    body: formData,
  });
}

export const adminFetchOrders = (status = 'all') =>
  apiRequest(`/api/orders${status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : ''}`);
export const adminUpdateOrderStatus = (id, payload) =>
  apiRequest(`/api/orders/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

export const adminFetchPromos = () => apiRequest('/api/admin/promos');
export const adminCreatePromo = (payload) =>
  apiRequest('/api/admin/promos', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
export const adminTogglePromo = (id, active) =>
  apiRequest(`/api/admin/promos/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ active }),
  });
export const adminDeletePromo = (id) =>
  apiRequest(`/api/admin/promos/${id}`, {
    method: 'DELETE',
  });

export const adminFetchTickets = () => apiRequest('/api/admin/tickets');
export const adminReplyTicket = (id, payload) =>
  apiRequest(`/api/admin/tickets/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

export const adminUpdateSettings = (payload) =>
  apiRequest('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
