const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  ''
).replace(/\/$/, '');

export function getAuthToken() {
  try {
    return (
      localStorage.getItem('aurexa_token') ||
      sessionStorage.getItem('aurexa_token') ||
      ''
    );
  } catch {
    return '';
  }
}

export function isRememberedSession() {
  try {
    if (sessionStorage.getItem('aurexa_token')) return false;
    return true;
  } catch {
    return true;
  }
}

export function setAuthToken(token, rememberMe = true) {
  try {
    localStorage.removeItem('aurexa_token');
    sessionStorage.removeItem('aurexa_token');
    if (token) {
      if (rememberMe !== false) {
        localStorage.setItem('aurexa_token', token);
      } else {
        sessionStorage.setItem('aurexa_token', token);
      }
    }
  } catch {
    // ignore storage errors
  }
}

export function clearStoredAuthSession() {
  try {
    localStorage.removeItem('aurexa_token');
    localStorage.removeItem('aurexa_user');
    sessionStorage.removeItem('aurexa_token');
    sessionStorage.removeItem('aurexa_user');
  } catch {
    // ignore
  }
}

const INTERACTIVE_AUTH_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/admin/login',
  '/api/auth/register',
  '/api/auth/change-password',
  '/api/auth/forgot-password',
  '/api/auth/verify-reset-token',
  '/api/auth/reset-password',
]);

async function apiRequest(path, options = {}) {
  const token = getAuthToken();
  const hadSession = Boolean(token);
  const headers = {
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (
      res.status === 401 &&
      hadSession &&
      !INTERACTIVE_AUTH_PATHS.has(path) &&
      typeof window !== 'undefined'
    ) {
      window.dispatchEvent(
        new CustomEvent('aurexa:session-expired', {
          detail: {
            message: data.error || 'Your session has expired. Please sign in again.',
          },
        })
      );
    }
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    throw err;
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
export async function loginUser({ email, password, rememberMe = true }) {
  const data = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password, rememberMe }),
  });
  setAuthToken(data.token, rememberMe);
  return data;
}

export async function adminLoginUser({ email, password }) {
  const data = await apiRequest('/api/auth/admin/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setAuthToken(data.token, false);
  return data;
}

export async function registerUser(payload) {
  const data = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setAuthToken(data.token, true);
  return data;
}

export async function logoutUser(payload = {}) {
  try {
    await apiRequest('/api/auth/logout', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } finally {
    clearStoredAuthSession();
  }
}

export const fetchCurrentUser = () => apiRequest('/api/auth/me');

export async function updateUserProfile(payload) {
  const data = await apiRequest('/api/auth/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  if (data.token) {
    setAuthToken(data.token, isRememberedSession());
  }
  return data;
}

export async function uploadProfileAvatar(file) {
  const formData = new FormData();
  formData.append('avatar', file);
  return apiRequest('/api/auth/profile/avatar', {
    method: 'POST',
    body: formData,
  });
}

export const removeProfileAvatar = () =>
  apiRequest('/api/auth/profile/avatar', {
    method: 'DELETE',
  });

// Customer Saved Addresses
export const fetchSavedAddresses = () => apiRequest('/api/auth/addresses');
export const createSavedAddress = (payload) =>
  apiRequest('/api/auth/addresses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
export const updateSavedAddress = (id, payload) =>
  apiRequest(`/api/auth/addresses/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
export const setDefaultSavedAddress = (id) =>
  apiRequest(`/api/auth/addresses/${id}/default`, {
    method: 'PATCH',
  });
export const deleteSavedAddress = (id) =>
  apiRequest(`/api/auth/addresses/${id}`, {
    method: 'DELETE',
  });

// Customer Wishlist Synchronization
export const fetchSyncedWishlist = () => apiRequest('/api/auth/wishlist');
export const addSyncedWishlistItem = (productId, product = {}) =>
  apiRequest('/api/auth/wishlist', {
    method: 'POST',
    body: JSON.stringify({ productId, product }),
  });
export const removeSyncedWishlistItem = (productId) =>
  apiRequest(`/api/auth/wishlist/${productId}`, {
    method: 'DELETE',
  });
export const syncWishlistBulk = (productIds, mode = 'merge') =>
  apiRequest('/api/auth/wishlist', {
    method: 'PUT',
    body: JSON.stringify({ productIds, mode }),
  });

export async function changeUserPassword(payload) {
  const data = await apiRequest('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (data.token) {
    setAuthToken(data.token, isRememberedSession());
  }
  return data;
}

export const requestPasswordReset = (email) =>
  apiRequest('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });

export const verifyResetToken = (token) =>
  apiRequest('/api/auth/verify-reset-token', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });

export const resetPasswordWithToken = (payload) =>
  apiRequest('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const fetchSyncedCart = () => apiRequest('/api/auth/cart');
export const saveSyncedCart = (payload) =>
  apiRequest('/api/auth/cart', {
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
export const validateCartWithBackend = (items) =>
  apiRequest('/api/products/validate-cart', {
    method: 'POST',
    body: JSON.stringify({ items }),
  });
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
    headers: orderPayload?.idempotencyKey
      ? { 'x-idempotency-key': String(orderPayload.idempotencyKey) }
      : {},
    body: JSON.stringify(orderPayload),
  });

export function fetchMyOrders(params = null) {
  if (!params || typeof params !== 'object') {
    return apiRequest('/api/orders/my');
  }
  const qs = new URLSearchParams({ paginated: '1' });
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      qs.set(k, String(v));
    }
  });
  return apiRequest(`/api/orders/my?${qs.toString()}`);
}

export const fetchMyOrderDetail = (orderRef) =>
  apiRequest(`/api/orders/my/${encodeURIComponent(String(orderRef).trim())}`);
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
export const adminFetchStats = (range = '30d') =>
  apiRequest(`/api/admin/stats?range=${encodeURIComponent(range)}`);
export const adminFetchReports = () => apiRequest('/api/admin/reports');

export function adminFetchUsers(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== 'all') qs.set(k, String(v));
  });
  const s = qs.toString();
  return apiRequest(`/api/admin/users${s ? `?${s}` : ''}`);
}
export const adminFetchUserDetail = (id) => apiRequest(`/api/admin/users/${id}`);
export const adminUpdateUser = (id, payload) =>
  apiRequest(`/api/admin/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
export const adminDeleteUser = (id) =>
  apiRequest(`/api/admin/users/${id}`, {
    method: 'DELETE',
  });

export function adminFetchProducts(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  });
  const s = qs.toString();
  return apiRequest(`/api/admin/products${s ? `?${s}` : ''}`);
}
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
export const adminDeleteProduct = (id, { force = false } = {}) =>
  apiRequest(`/api/products/${id}${force ? '?force=1' : ''}`, {
    method: 'DELETE',
  });

export function adminFetchInventory(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  });
  const s = qs.toString();
  return apiRequest(`/api/admin/inventory${s ? `?${s}` : ''}`);
}
export const adminAdjustInventory = (payload) =>
  apiRequest('/api/admin/inventory/adjust', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const adminFetchCategories = () => apiRequest('/api/admin/categories');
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

export function adminFetchOrders(paramsOrStatus = 'all') {
  if (typeof paramsOrStatus === 'string') {
    return apiRequest(
      `/api/orders${paramsOrStatus && paramsOrStatus !== 'all' ? `?status=${encodeURIComponent(paramsOrStatus)}` : ''}`
    );
  }
  const qs = new URLSearchParams();
  Object.entries(paramsOrStatus || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== 'all') qs.set(k, String(v));
  });
  const s = qs.toString();
  return apiRequest(`/api/orders${s ? `?${s}` : ''}`);
}
export const adminFetchOrderDetail = (idOrRef) =>
  apiRequest(`/api/orders/${encodeURIComponent(idOrRef)}`);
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
export const adminUpdatePromo = (id, payload) =>
  apiRequest(`/api/admin/promos/${id}`, {
    method: 'PUT',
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

export const adminFetchSettings = () => apiRequest('/api/admin/settings');
export const adminUpdateSettings = (payload) =>
  apiRequest('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export function adminFetchReviews(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== 'all') {
      qs.set(k, String(v));
    }
  });
  const s = qs.toString();
  return apiRequest(`/api/admin/reviews${s ? `?${s}` : ''}`);
}

export const adminDeleteReview = (id) =>
  apiRequest(`/api/admin/reviews/${id}`, {
    method: 'DELETE',
  });
