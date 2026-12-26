import bcrypt from 'bcryptjs';
import db from '../config/database.js';
import { UserModel } from '../models/User.js';
import {
  signToken,
  setSessionCookie,
  clearSessionCookie,
  tryVerifyTokenSilent,
  checkLoginRateLimit,
  recordFailedLoginAttempt,
  clearFailedLoginAttempts,
} from '../middleware/authMiddleware.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CHARS_REGEX = /^[0-9+\-\s()]{7,25}$/;

function toPublicUser(user) {
  if (!user) return null;
  const { tokenVersion: _tv, password_hash: _ph, ...safe } = user;
  return safe;
}

export function validatePasswordStrength(password) {
  const str = String(password || '');
  if (str.length < 8) {
    return 'Password must be at least 8 characters long';
  }
  if (str.length > 128) {
    return 'Password cannot exceed 128 characters';
  }
  if (!/[A-Za-z]/.test(str) || !/[0-9]/.test(str)) {
    return 'Password must contain at least one letter and one number';
  }
  return null;
}

function validatePhone(phone, required = false) {
  const trimmed = String(phone || '').trim();
  if (!trimmed) {
    return required ? 'Phone number is required' : null;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (!PHONE_CHARS_REGEX.test(trimmed) || digits.length < 7 || digits.length > 15) {
    return 'Enter a valid phone number (7–15 digits)';
  }
  return null;
}

function validateAddressPayload(payload = {}) {
  const label = String(payload.label || 'Home').trim();
  const fullName = String(payload.fullName || '').trim();
  const phone = String(payload.phone || '').trim();
  const addressLine1 = String(payload.addressLine1 || '').trim();
  const city = String(payload.city || '').trim();
  const district = String(payload.district || '').trim();
  const postalCode = String(payload.postalCode || '').trim();
  const country = String(payload.country || '').trim();

  if (label.length < 1 || label.length > 32) {
    return 'Address label must be between 1 and 32 characters';
  }
  if (fullName.length < 2) {
    return 'Recipient full name is required (at least 2 characters)';
  }
  const phoneErr = validatePhone(phone, true);
  if (phoneErr) return phoneErr;
  if (addressLine1.length < 4) {
    return 'Address line 1 is required (at least 4 characters)';
  }
  if (city.length < 2) {
    return 'City is required';
  }
  if (district.length < 2) {
    return 'District / State is required';
  }
  if (postalCode.length < 3 || postalCode.length > 12) {
    return 'A valid postal code (3–12 characters) is required';
  }
  if (country.length < 2) {
    return 'Country is required';
  }
  return null;
}

function assertNotCrossUser(req, res) {
  const bodyUserId = req.body?.userId;
  if (
    bodyUserId !== undefined &&
    bodyUserId !== null &&
    Number(bodyUserId) !== Number(req.user.id)
  ) {
    res.status(403).json({ error: 'Forbidden: Cannot access or modify another customer account' });
    return true;
  }
  return false;
}

export const authController = {
  async login(req, res) {
    const { email, password, rememberMe = true } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanEmail || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }

    const rateCheck = checkLoginRateLimit(req, cleanEmail);
    if (rateCheck.blocked) {
      res.set('Retry-After', String(rateCheck.retryAfterSec));
      return res.status(429).json({
        error: `Too many failed sign-in attempts. Please try again in ${Math.ceil(rateCheck.retryAfterSec / 60)} minute(s).`,
      });
    }

    const row = await UserModel.findByEmailWithHash(cleanEmail);
    if (!row || !bcrypt.compareSync(String(password), row.password_hash)) {
      recordFailedLoginAttempt(req, cleanEmail);
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    if (row.active === 0) {
      return res
        .status(403)
        .json({ error: 'This account has been suspended by an administrator' });
    }

    clearFailedLoginAttempts(req, cleanEmail);

    const authUser = await UserModel.findAuthRecordById(row.id);
    const persist = rememberMe !== false;
    const token = signToken(authUser, { rememberMe: persist });
    setSessionCookie(res, token, persist);

    return res.json({
      token,
      rememberMe: persist,
      user: toPublicUser(authUser),
    });
  },

  async adminLogin(req, res) {
    const { email, password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanEmail || !password) {
      return res.status(400).json({ error: 'Admin email and password are required' });
    }

    const rateCheck = checkLoginRateLimit(req, cleanEmail);
    if (rateCheck.blocked) {
      res.set('Retry-After', String(rateCheck.retryAfterSec));
      return res.status(429).json({
        error: 'Too many failed administrator login attempts. Please wait before retrying.',
      });
    }

    const row = await UserModel.findByEmailWithHash(cleanEmail);
    if (!row || !bcrypt.compareSync(String(password), row.password_hash)) {
      recordFailedLoginAttempt(req, cleanEmail);
      return res.status(401).json({ error: 'Invalid administrator credentials' });
    }
    if (row.role !== 'admin') {
      recordFailedLoginAttempt(req, cleanEmail);
      return res.status(403).json({ error: 'Access denied: Admin authorization required' });
    }
    if (row.active === 0) {
      return res.status(403).json({ error: 'Administrator account is disabled' });
    }

    clearFailedLoginAttempts(req, cleanEmail);

    const authUser = await UserModel.findAuthRecordById(row.id);
    const token = signToken(authUser, { rememberMe: false });
    setSessionCookie(res, token, false);

    return res.json({
      token,
      user: toPublicUser(authUser),
    });
  },

  async register(req, res) {
    const { name, email, phone = '', password, confirmPassword } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Full name is required (at least 2 characters)' });
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please provide a valid email address' });
    }

    const phoneErr = validatePhone(phone, true);
    if (phoneErr) {
      return res.status(400).json({ error: phoneErr });
    }

    const pwErr = validatePasswordStrength(password);
    if (pwErr) {
      return res.status(400).json({ error: pwErr });
    }

    if (confirmPassword !== undefined && String(password) !== String(confirmPassword)) {
      return res.status(400).json({ error: 'Password and confirm password do not match' });
    }

    const existing = await UserModel.findByEmailWithHash(cleanEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email address already exists' });
    }

    const created = await UserModel.create({
      name: cleanName,
      email: cleanEmail,
      password,
      role: 'customer',
      phone,
    });

    const token = signToken(created, { rememberMe: true });
    setSessionCookie(res, token, true);

    return res.status(201).json({
      token,
      user: toPublicUser(created),
    });
  },

  async logout(req, res) {
    const verified = await tryVerifyTokenSilent(req);
    if (verified?.id && (req.body?.revokeAll || verified.role === 'admin')) {
      await UserModel.incrementTokenVersion(verified.id);
    }
    clearSessionCookie(res);
    return res.json({ ok: true, message: 'Signed out successfully' });
  },

  async getMe(req, res) {
    const user = await UserModel.findById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.json({ user });
  },

  async updateProfile(req, res) {
    if (assertNotCrossUser(req, res)) return;

    const { name, email, phone, address, city, avatarUrl, currentPassword, newPassword } =
      req.body || {};

    const currentRow = await db.get('SELECT * FROM users WHERE id = ?', Number(req.user.id));
    if (!currentRow) return res.status(404).json({ error: 'User not found' });

    if (name !== undefined && String(name).trim().length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters' });
    }
    if (phone !== undefined && String(phone).trim() !== '') {
      const phoneErr = validatePhone(phone, false);
      if (phoneErr) return res.status(400).json({ error: phoneErr });
    }

    let emailChanged = false;
    let cleanNextEmail;
    if (email !== undefined) {
      cleanNextEmail = String(email).trim().toLowerCase();
      if (!EMAIL_REGEX.test(cleanNextEmail)) {
        return res.status(400).json({ error: 'Please provide a valid email address' });
      }
      if (cleanNextEmail !== String(currentRow.email).toLowerCase()) {
        emailChanged = true;
        if (!currentPassword) {
          return res
            .status(400)
            .json({ error: 'Current password is required to update your email address' });
        }
        if (!bcrypt.compareSync(String(currentPassword), currentRow.password_hash)) {
          return res
            .status(401)
            .json({ error: 'Current password is incorrect — email was not changed' });
        }
        const dup = await UserModel.findByEmailWithHash(cleanNextEmail);
        if (dup && Number(dup.id) !== Number(req.user.id)) {
          return res
            .status(409)
            .json({ error: 'An account with this email address already exists' });
        }
      }
    }

    if (newPassword && String(newPassword).trim() !== '') {
      if (!currentPassword) {
        return res
          .status(400)
          .json({ error: 'Current password is required to set a new password' });
      }
      const pwErr = validatePasswordStrength(newPassword);
      if (pwErr) return res.status(400).json({ error: pwErr });

      const pwResult = await UserModel.changePassword(req.user.id, currentPassword, newPassword);
      if (!pwResult.ok) {
        return res.status(pwResult.status || 400).json({ error: pwResult.error });
      }
    }

    const updated = await UserModel.updateProfile(req.user.id, {
      name,
      email: cleanNextEmail,
      phone,
      address,
      city,
      avatarUrl,
    });
    if (!updated) return res.status(404).json({ error: 'User not found' });

    const freshAuth = await UserModel.findAuthRecordById(req.user.id);
    const persist = freshAuth?.role !== 'admin';
    const freshToken = signToken(freshAuth, { rememberMe: persist });
    setSessionCookie(res, freshToken, persist);

    return res.json({
      user: updated,
      ...(newPassword || emailChanged ? { token: freshToken } : {}),
    });
  },

  async uploadAvatar(req, res) {
    if (!req.file) {
      return res.status(400).json({ error: 'Please select a valid image file (JPG, PNG, WEBP, GIF)' });
    }
    const avatarUrl = req.uploadedImageUrl || `/uploads/${req.file.filename}`;
    const updated = await UserModel.updateProfile(req.user.id, { avatarUrl });
    if (!updated) return res.status(404).json({ error: 'User not found' });
    return res.json({ avatarUrl, user: updated });
  },

  async removeAvatar(req, res) {
    const updated = await UserModel.updateProfile(req.user.id, { avatarUrl: '' });
    if (!updated) return res.status(404).json({ error: 'User not found' });
    return res.json({ avatarUrl: '', user: updated });
  },

  async changePassword(req, res) {
    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res
        .status(400)
        .json({ error: 'Current password and new password are required' });
    }
    if (confirmPassword !== undefined && String(newPassword) !== String(confirmPassword)) {
      return res.status(400).json({ error: 'New password and confirmation do not match' });
    }

    const pwErr = validatePasswordStrength(newPassword);
    if (pwErr) {
      return res.status(400).json({ error: pwErr });
    }

    const result = await UserModel.changePassword(req.user.id, currentPassword, newPassword);
    if (!result.ok) {
      return res.status(result.status || 400).json({ error: result.error });
    }

    const persist = result.user?.role !== 'admin';
    const freshToken = signToken(result.user, { rememberMe: persist });
    setSessionCookie(res, freshToken, persist);

    return res.json({
      ok: true,
      message: 'Your password has been changed successfully.',
      token: freshToken,
      user: toPublicUser(result.user),
    });
  },

  async forgotPassword(req, res) {
    const { email } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }

    const uniformResponse = {
      ok: true,
      message:
        'If an active customer account matches that email address, password reset instructions (valid for 15 minutes) have been sent.',
    };

    const row = await UserModel.findByEmailWithHash(cleanEmail);
    if (!row || row.active === 0 || row.role !== 'customer') {
      return res.json(uniformResponse);
    }

    const { rawToken, expiresAt } = await UserModel.issuePasswordResetToken(row.id);

    if (typeof globalThis.__AUREXA_MAIL_TRANSPORT__ === 'function') {
      try {
        await globalThis.__AUREXA_MAIL_TRANSPORT__({
          to: row.email,
          subject: 'AUREXA Password Reset Request',
          resetToken: rawToken,
          expiresAt,
        });
      } catch {
        // Keep uniform response even on downstream mail transport errors
      }
    }

    return res.json(uniformResponse);
  },

  async verifyResetToken(req, res) {
    const { token } = req.body || {};
    const check = await UserModel.verifyPasswordResetToken(token);
    if (!check.valid) {
      return res.status(400).json({ valid: false, error: check.error });
    }
    return res.json({ valid: true, expiresAt: check.expiresAt });
  },

  async resetPassword(req, res) {
    const { token, password, confirmPassword } = req.body || {};
    if (!token) {
      return res.status(400).json({ error: 'A valid password reset token is required' });
    }
    if (!password) {
      return res.status(400).json({ error: 'Please enter a new password' });
    }
    if (confirmPassword !== undefined && String(password) !== String(confirmPassword)) {
      return res.status(400).json({ error: 'New password and confirm password do not match' });
    }

    const pwErr = validatePasswordStrength(password);
    if (pwErr) {
      return res.status(400).json({ error: pwErr });
    }

    const consumed = await UserModel.consumePasswordResetToken(token, password);
    if (!consumed.ok) {
      return res.status(400).json({ error: consumed.error });
    }

    clearSessionCookie(res);
    return res.json({
      ok: true,
      message: 'Password reset successful. Please sign in with your new password.',
    });
  },

  async getCart(req, res) {
    const row = await db.get(
      'SELECT cart_json, saved_json, updated_at FROM user_carts WHERE user_id = ?',
      Number(req.user.id)
    );
    if (!row) {
      return res.json({ cart: [], savedForLater: [], updatedAt: null });
    }
    let cart = [];
    let savedForLater = [];
    try {
      const parsedCart = JSON.parse(row.cart_json || '[]');
      cart = Array.isArray(parsedCart) ? parsedCart : [];
    } catch {
      cart = [];
    }
    try {
      const parsedSaved = JSON.parse(row.saved_json || '[]');
      savedForLater = Array.isArray(parsedSaved) ? parsedSaved : [];
    } catch {
      savedForLater = [];
    }
    return res.json({
      cart,
      savedForLater,
      updatedAt: row.updated_at,
    });
  },

  async syncCart(req, res) {
    if (assertNotCrossUser(req, res)) return;
    const { cart = [], savedForLater = [] } = req.body || {};
    if (!Array.isArray(cart) || !Array.isArray(savedForLater)) {
      return res.status(400).json({ error: 'cart and savedForLater must be arrays' });
    }

    const sanitizeSyncList = (arr) =>
      arr
        .slice(0, 100)
        .filter((it) => it && Number.isFinite(Number(it.id)) && Number(it.id) > 0)
        .map((it) => ({
          ...it,
          id: Number(it.id),
          quantity: Math.min(999, Math.max(1, Math.floor(Number(it.quantity) || 1))),
        }));

    const safeCart = sanitizeSyncList(cart);
    const safeSaved = sanitizeSyncList(savedForLater);

    await db.run(
      `
        INSERT INTO user_carts (user_id, cart_json, saved_json, updated_at)
        VALUES (?, ?, ?, datetime('now'))
        ON CONFLICT(user_id) DO UPDATE SET
          cart_json = excluded.cart_json,
          saved_json = excluded.saved_json,
          updated_at = datetime('now')
      `,
      Number(req.user.id),
      JSON.stringify(safeCart),
      JSON.stringify(safeSaved)
    );

    return res.json({ synced: true, count: safeCart.length });
  },

  // ==================== SAVED SHIPPING ADDRESSES ====================
  async getAddresses(req, res) {
    return res.json(await UserModel.listAddresses(req.user.id));
  },

  async createAddress(req, res) {
    if (assertNotCrossUser(req, res)) return;
    const err = validateAddressPayload(req.body || {});
    if (err) {
      return res.status(400).json({ error: err });
    }
    const created = await UserModel.createAddress(req.user.id, req.body || {});
    return res.status(201).json(created);
  },

  async updateAddress(req, res) {
    if (assertNotCrossUser(req, res)) return;
    const existing = await UserModel.findAddressById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Shipping address not found' });
    }
    if (Number(existing.userId) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Forbidden: You can only edit your own addresses' });
    }

    const merged = { ...existing, ...(req.body || {}) };
    const err = validateAddressPayload(merged);
    if (err) {
      return res.status(400).json({ error: err });
    }

    const updated = await UserModel.updateAddress(req.user.id, req.params.id, req.body || {});
    return res.json(updated);
  },

  async setDefaultAddress(req, res) {
    const existing = await UserModel.findAddressById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Shipping address not found' });
    }
    if (Number(existing.userId) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Forbidden: You can only modify your own addresses' });
    }
    const list = await UserModel.setDefaultAddress(req.user.id, req.params.id);
    return res.json(list);
  },

  async deleteAddress(req, res) {
    const existing = await UserModel.findAddressById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Shipping address not found' });
    }
    if (Number(existing.userId) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Forbidden: You can only delete your own addresses' });
    }
    await UserModel.deleteAddress(req.user.id, req.params.id);
    return res.json({
      deleted: true,
      id: Number(req.params.id),
      addresses: await UserModel.listAddresses(req.user.id),
    });
  },

  // ==================== CUSTOMER WISHLIST ====================
  async getWishlist(req, res) {
    return res.json(await UserModel.getWishlist(req.user.id));
  },

  async addWishlistItem(req, res) {
    if (assertNotCrossUser(req, res)) return;
    const { productId, product } = req.body || {};
    const pid = Number(productId ?? product?.id);
    if (!Number.isFinite(pid) || pid <= 0) {
      return res.status(400).json({ error: 'A valid productId is required' });
    }
    const wl = await UserModel.addWishlistItem(req.user.id, pid, product || {});
    return res.status(201).json(wl);
  },

  async removeWishlistItem(req, res) {
    const pid = Number(req.params.productId);
    if (!Number.isFinite(pid) || pid <= 0) {
      return res.status(400).json({ error: 'A valid productId is required' });
    }
    const wl = await UserModel.removeWishlistItem(req.user.id, pid);
    return res.json(wl);
  },

  async syncWishlist(req, res) {
    if (assertNotCrossUser(req, res)) return;
    const { productIds = [], mode = 'merge' } = req.body || {};
    if (!Array.isArray(productIds)) {
      return res.status(400).json({ error: 'productIds must be an array' });
    }
    const wl = await UserModel.syncWishlist(
      req.user.id,
      productIds,
      mode === 'replace' ? 'replace' : 'merge'
    );
    return res.json(wl);
  },
};
