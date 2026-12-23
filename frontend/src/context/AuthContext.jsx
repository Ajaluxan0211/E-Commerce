import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  loginUser,
  adminLoginUser,
  registerUser,
  logoutUser,
  fetchCurrentUser,
  updateUserProfile,
  uploadProfileAvatar,
  removeProfileAvatar,
  changeUserPassword,
  getAuthToken,
  isRememberedSession,
  clearStoredAuthSession,
} from '../services/api';

const AuthContext = createContext(null);

function parseJwtExpMs(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(base64));
    if (typeof json.exp === 'number') {
      return json.exp * 1000;
    }
  } catch {
    return null;
  }
  return null;
}

function readCachedUser() {
  try {
    const token = getAuthToken();
    if (!token) return null;
    const raw =
      localStorage.getItem('aurexa_user') || sessionStorage.getItem('aurexa_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function persistCachedUser(userObj) {
  try {
    localStorage.removeItem('aurexa_user');
    sessionStorage.removeItem('aurexa_user');
    if (userObj) {
      if (isRememberedSession()) {
        localStorage.setItem('aurexa_user', JSON.stringify(userObj));
      } else {
        sessionStorage.setItem('aurexa_user', JSON.stringify(userObj));
      }
    }
  } catch {
    // ignore storage errors
  }
}

export function AuthProvider({ children, onNotify }) {
  const [user, setUser] = useState(() => readCachedUser());
  // Always verify session on mount against backend DB — never trust unverified localStorage role data
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState('');
  const expiryTimerRef = useRef(null);

  const scheduleTokenExpiryCheck = useCallback(
    (token) => {
      if (expiryTimerRef.current) {
        clearTimeout(expiryTimerRef.current);
        expiryTimerRef.current = null;
      }
      const expMs = parseJwtExpMs(token);
      if (!expMs) return;

      const remainingMs = expMs - Date.now();
      if (remainingMs <= 0) {
        clearStoredAuthSession();
        setUser(null);
        setSessionExpiredNotice('Your session has expired. Please sign in again.');
        return;
      }

      // Cap setTimeout to 24h max safe interval
      const delay = Math.min(remainingMs + 250, 24 * 60 * 60 * 1000);
      expiryTimerRef.current = setTimeout(() => {
        if (Date.now() >= expMs) {
          clearStoredAuthSession();
          setUser(null);
          const msg = 'Your session has expired. Please sign in again.';
          setSessionExpiredNotice(msg);
          onNotify?.(msg, 'info');
        }
      }, delay);
    },
    [onNotify]
  );

  // Verify current session with backend (/api/auth/me supports both Bearer token and HttpOnly cookie)
  useEffect(() => {
    let active = true;
    const token = getAuthToken();

    fetchCurrentUser()
      .then((res) => {
        if (!active) return;
        if (res?.user) {
          setUser(res.user);
          persistCachedUser(res.user);
          if (token) scheduleTokenExpiryCheck(token);
        } else {
          clearStoredAuthSession();
          setUser(null);
        }
      })
      .catch(() => {
        if (!active) return;
        clearStoredAuthSession();
        setUser(null);
      })
      .finally(() => {
        if (active) setLoadingAuth(false);
      });

    return () => {
      active = false;
      if (expiryTimerRef.current) clearTimeout(expiryTimerRef.current);
    };
  }, [scheduleTokenExpiryCheck]);

  // Listen for 401 session expiration events from API calls
  useEffect(() => {
    const handleExpired = (e) => {
      const msg =
        e?.detail?.message || 'Your session has expired. Please sign in again.';
      clearStoredAuthSession();
      setUser(null);
      setSessionExpiredNotice(msg);
      onNotify?.(msg, 'info');
    };
    window.addEventListener('aurexa:session-expired', handleExpired);
    return () => window.removeEventListener('aurexa:session-expired', handleExpired);
  }, [onNotify]);

  useEffect(() => {
    persistCachedUser(user);
  }, [user]);

  const clearSessionExpiredNotice = useCallback(() => {
    setSessionExpiredNotice('');
  }, []);

  const login = useCallback(
    async (credentials) => {
      const data = await loginUser(credentials);
      setSessionExpiredNotice('');
      setUser(data.user);
      scheduleTokenExpiryCheck(data.token);
      return data.user;
    },
    [scheduleTokenExpiryCheck]
  );

  const adminLogin = useCallback(
    async (credentials) => {
      const data = await adminLoginUser(credentials);
      setSessionExpiredNotice('');
      setUser(data.user);
      scheduleTokenExpiryCheck(data.token);
      return data.user;
    },
    [scheduleTokenExpiryCheck]
  );

  const register = useCallback(
    async (payload) => {
      const data = await registerUser(payload);
      setSessionExpiredNotice('');
      setUser(data.user);
      scheduleTokenExpiryCheck(data.token);
      return data.user;
    },
    [scheduleTokenExpiryCheck]
  );

  const updateProfile = useCallback(
    async (payload) => {
      const data = await updateUserProfile(payload);
      setUser(data.user);
      if (data.token) scheduleTokenExpiryCheck(data.token);
      return data.user;
    },
    [scheduleTokenExpiryCheck]
  );

  const uploadAvatar = useCallback(async (file) => {
    const data = await uploadProfileAvatar(file);
    if (data.user) setUser(data.user);
    return data;
  }, []);

  const removeAvatar = useCallback(async () => {
    const data = await removeProfileAvatar();
    if (data.user) setUser(data.user);
    return data;
  }, []);

  const changePassword = useCallback(
    async (payload) => {
      const data = await changeUserPassword(payload);
      if (data.user) setUser(data.user);
      if (data.token) scheduleTokenExpiryCheck(data.token);
      return data;
    },
    [scheduleTokenExpiryCheck]
  );

  const logout = useCallback(async (options = {}) => {
    if (expiryTimerRef.current) {
      clearTimeout(expiryTimerRef.current);
      expiryTimerRef.current = null;
    }
    // Notify listeners (such as CartContext) BEFORE wiping token so pending cart changes can flush if needed
    window.dispatchEvent(new CustomEvent('aurexa:before-logout'));
    setUser(null);
    await logoutUser(options).catch(() => {
      clearStoredAuthSession();
    });
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loadingAuth,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'admin',
        isCustomer: user?.role === 'customer',
        sessionExpiredNotice,
        clearSessionExpiredNotice,
        login,
        adminLogin,
        register,
        updateProfile,
        uploadAvatar,
        removeAvatar,
        changePassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuthContext must be used within AuthProvider');
  return ctx;
}
