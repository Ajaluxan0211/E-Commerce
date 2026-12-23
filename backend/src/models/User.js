import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import db from '../config/database.js';

const BCRYPT_ROUNDS = 10;
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes

function formatUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    phone: row.phone || '',
    address: row.address || '',
    city: row.city || '',
    avatarUrl: row.avatar_url || '',
    active: row.active === undefined ? true : Boolean(row.active),
    createdAt: row.created_at,
  };
}

function formatAddress(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    label: row.label || 'Home',
    fullName: row.full_name,
    phone: row.phone,
    addressLine1: row.address_line1,
    addressLine2: row.address_line2 || '',
    city: row.city,
    district: row.district,
    postalCode: row.postal_code,
    country: row.country || 'United States',
    isDefault: Boolean(row.is_default),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function hashResetToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export const UserModel = {
  findByEmailWithHash(email) {
    return db
      .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)')
      .get(String(email || '').trim());
  },

  findById(id) {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id));
    return formatUser(row);
  },

  findAuthRecordById(id) {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id));
    if (!row) return null;
    return {
      ...formatUser(row),
      tokenVersion: Number(row.token_version || 0),
    };
  },

  create({ name, email, password, role = 'customer', phone = '', address = '', city = '' }) {
    const hash = bcrypt.hashSync(String(password), BCRYPT_ROUNDS);
    const normalizedEmail = String(email).trim().toLowerCase();
    // Public registration callers pass 'customer'; guard against accidental role escalation
    const safeRole = role === 'admin' ? 'admin' : 'customer';
    const res = db
      .prepare(
        'INSERT INTO users (name, email, password_hash, role, phone, address, city, active, token_version) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)'
      )
      .run(
        String(name).trim(),
        normalizedEmail,
        hash,
        safeRole,
        String(phone).trim(),
        String(address).trim(),
        String(city).trim()
      );
    return this.findAuthRecordById(res.lastInsertRowid);
  },

  updateProfile(id, { name, email, phone, address, city, avatarUrl }) {
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id));
    if (!existing) return null;

    const nextEmail =
      email !== undefined ? String(email).trim().toLowerCase() : existing.email;

    db.prepare(`
      UPDATE users
      SET name = ?, email = ?, phone = ?, address = ?, city = ?, avatar_url = ?
      WHERE id = ?
    `).run(
      name !== undefined ? String(name).trim() : existing.name,
      nextEmail,
      phone !== undefined ? String(phone).trim() : existing.phone,
      address !== undefined ? String(address).trim() : existing.address,
      city !== undefined ? String(city).trim() : existing.city,
      avatarUrl !== undefined ? String(avatarUrl).trim() : existing.avatar_url || '',
      Number(id)
    );

    return this.findById(id);
  },

  // ==================== SAVED SHIPPING ADDRESSES ====================
  listAddresses(userId) {
    const rows = db
      .prepare(
        'SELECT * FROM user_addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC'
      )
      .all(Number(userId));
    return rows.map(formatAddress);
  },

  findAddressById(addressId) {
    const row = db
      .prepare('SELECT * FROM user_addresses WHERE id = ?')
      .get(Number(addressId));
    return formatAddress(row);
  },

  createAddress(userId, payload) {
    const uid = Number(userId);
    const existingCount = db
      .prepare('SELECT COUNT(*) AS cnt FROM user_addresses WHERE user_id = ?')
      .get(uid).cnt;
    const makeDefault = existingCount === 0 || Boolean(payload.isDefault);

    db.exec('BEGIN');
    try {
      if (makeDefault) {
        db.prepare('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?').run(uid);
      }

      const res = db
        .prepare(`
          INSERT INTO user_addresses (
            user_id, label, full_name, phone, address_line1, address_line2,
            city, district, postal_code, country, is_default, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        `)
        .run(
          uid,
          String(payload.label || 'Home').trim(),
          String(payload.fullName).trim(),
          String(payload.phone).trim(),
          String(payload.addressLine1).trim(),
          String(payload.addressLine2 || '').trim(),
          String(payload.city).trim(),
          String(payload.district).trim(),
          String(payload.postalCode).trim(),
          String(payload.country || 'United States').trim(),
          makeDefault ? 1 : 0
        );

      if (makeDefault) {
        db.prepare('UPDATE users SET address = ?, city = ? WHERE id = ?').run(
          String(payload.addressLine1).trim(),
          String(payload.city).trim(),
          uid
        );
      }

      db.exec('COMMIT');
      return this.findAddressById(res.lastInsertRowid);
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },

  updateAddress(userId, addressId, payload) {
    const uid = Number(userId);
    const aid = Number(addressId);
    const existing = db
      .prepare('SELECT * FROM user_addresses WHERE id = ? AND user_id = ?')
      .get(aid, uid);
    if (!existing) return null;

    const totalForUser = db
      .prepare('SELECT COUNT(*) AS cnt FROM user_addresses WHERE user_id = ?')
      .get(uid).cnt;

    const makeDefault =
      totalForUser <= 1
        ? true
        : payload.isDefault !== undefined
          ? Boolean(payload.isDefault)
          : Boolean(existing.is_default);

    const nextLine1 =
      payload.addressLine1 !== undefined
        ? String(payload.addressLine1).trim()
        : existing.address_line1;
    const nextCity =
      payload.city !== undefined ? String(payload.city).trim() : existing.city;

    db.exec('BEGIN');
    try {
      if (makeDefault) {
        db.prepare('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?').run(uid);
      }

      db.prepare(`
        UPDATE user_addresses
        SET label = ?, full_name = ?, phone = ?, address_line1 = ?, address_line2 = ?,
            city = ?, district = ?, postal_code = ?, country = ?, is_default = ?,
            updated_at = datetime('now')
        WHERE id = ? AND user_id = ?
      `).run(
        payload.label !== undefined ? String(payload.label).trim() : existing.label,
        payload.fullName !== undefined ? String(payload.fullName).trim() : existing.full_name,
        payload.phone !== undefined ? String(payload.phone).trim() : existing.phone,
        nextLine1,
        payload.addressLine2 !== undefined
          ? String(payload.addressLine2).trim()
          : existing.address_line2,
        nextCity,
        payload.district !== undefined ? String(payload.district).trim() : existing.district,
        payload.postalCode !== undefined
          ? String(payload.postalCode).trim()
          : existing.postal_code,
        payload.country !== undefined ? String(payload.country).trim() : existing.country,
        makeDefault ? 1 : 0,
        aid,
        uid
      );

      if (makeDefault) {
        db.prepare('UPDATE users SET address = ?, city = ? WHERE id = ?').run(
          nextLine1,
          nextCity,
          uid
        );
      }

      db.exec('COMMIT');
      return this.findAddressById(aid);
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },

  setDefaultAddress(userId, addressId) {
    const uid = Number(userId);
    const aid = Number(addressId);
    const existing = db
      .prepare('SELECT * FROM user_addresses WHERE id = ? AND user_id = ?')
      .get(aid, uid);
    if (!existing) return null;

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?').run(uid);
      db.prepare(
        "UPDATE user_addresses SET is_default = 1, updated_at = datetime('now') WHERE id = ? AND user_id = ?"
      ).run(aid, uid);
      db.prepare('UPDATE users SET address = ?, city = ? WHERE id = ?').run(
        existing.address_line1,
        existing.city,
        uid
      );
      db.exec('COMMIT');
      return this.listAddresses(uid);
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },

  deleteAddress(userId, addressId) {
    const uid = Number(userId);
    const aid = Number(addressId);
    const existing = db
      .prepare('SELECT * FROM user_addresses WHERE id = ? AND user_id = ?')
      .get(aid, uid);
    if (!existing) return false;

    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM user_addresses WHERE id = ? AND user_id = ?').run(aid, uid);
      if (existing.is_default) {
        const fallback = db
          .prepare('SELECT * FROM user_addresses WHERE user_id = ? ORDER BY id DESC LIMIT 1')
          .get(uid);
        if (fallback) {
          db.prepare('UPDATE user_addresses SET is_default = 1 WHERE id = ?').run(fallback.id);
          db.prepare('UPDATE users SET address = ?, city = ? WHERE id = ?').run(
            fallback.address_line1,
            fallback.city,
            uid
          );
        }
      }
      db.exec('COMMIT');
      return true;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },

  // ==================== BACKEND-SYNCHRONIZED WISHLIST ====================
  getWishlist(userId) {
    const uid = Number(userId);
    const rows = db
      .prepare(`
        SELECT uw.product_id AS wl_product_id,
               uw.product_snapshot_json,
               uw.created_at AS wl_added_at,
               p.*
        FROM user_wishlists uw
        LEFT JOIN products p ON p.id = uw.product_id
        WHERE uw.user_id = ?
        ORDER BY uw.created_at DESC, uw.rowid DESC
      `)
      .all(uid);

    const items = rows.map((r) => {
      let snap = {};
      try {
        snap = JSON.parse(r.product_snapshot_json || '{}');
      } catch {
        snap = {};
      }

      if (r.id !== null && r.id !== undefined) {
        let colors = ['#17191f'];
        try {
          colors = JSON.parse(r.colors_json || '["#17191f"]');
        } catch {
          colors = ['#17191f'];
        }
        const stock = Number(r.stock || 0);
        const inStock = Boolean(r.in_stock) && stock > 0;
        return {
          id: Number(r.id),
          name: r.name,
          brand: r.brand,
          category: r.category,
          badge: r.badge,
          badgeColor: r.badge_color,
          rating: Number(r.rating || 4.8),
          reviews: Number(r.reviews || 0),
          price: Number(r.price),
          originalPrice: Number(r.original_price ?? r.price),
          stock,
          inStock,
          available: true,
          image: r.image,
          colors,
          addedAt: r.wl_added_at,
        };
      }

      // Product was removed from catalog — surface gracefully as unavailable
      return {
        id: Number(r.wl_product_id),
        name: snap.name || `Archived Item #${r.wl_product_id}`,
        brand: snap.brand || 'AUREXA',
        category: snap.category || 'Archived',
        badge: 'Unavailable',
        badgeColor: 'bg-rose-500/80 text-white',
        rating: Number(snap.rating || 0),
        reviews: Number(snap.reviews || 0),
        price: Number(snap.price || 0),
        originalPrice: Number(snap.originalPrice || snap.price || 0),
        stock: 0,
        inStock: false,
        available: false,
        image: snap.image || '/images/hero-obsidian.jpg',
        colors: Array.isArray(snap.colors) ? snap.colors : ['#17191f'],
        addedAt: r.wl_added_at,
      };
    });

    return {
      productIds: items.map((it) => Number(it.id)),
      items,
    };
  },

  addWishlistItem(userId, productId, clientSnapshot = {}) {
    const uid = Number(userId);
    const pid = Number(productId);
    if (!Number.isFinite(pid) || pid <= 0) {
      throw new Error('Valid productId is required');
    }

    const dbProd = db.prepare('SELECT * FROM products WHERE id = ?').get(pid);
    const snapshot = dbProd
      ? {
          name: dbProd.name,
          brand: dbProd.brand,
          category: dbProd.category,
          price: Number(dbProd.price),
          originalPrice: Number(dbProd.original_price ?? dbProd.price),
          image: dbProd.image,
        }
      : {
          name: clientSnapshot.name || `Product #${pid}`,
          brand: clientSnapshot.brand || 'AUREXA',
          category: clientSnapshot.category || 'Catalog',
          price: Number(clientSnapshot.price || 0),
          originalPrice: Number(clientSnapshot.originalPrice || clientSnapshot.price || 0),
          image: clientSnapshot.image || '/images/hero-obsidian.jpg',
        };

    db.prepare(`
      INSERT INTO user_wishlists (user_id, product_id, product_snapshot_json, created_at)
      VALUES (?, ?, ?, datetime('now'))
      ON CONFLICT(user_id, product_id) DO UPDATE SET
        product_snapshot_json = excluded.product_snapshot_json
    `).run(uid, pid, JSON.stringify(snapshot));

    return this.getWishlist(uid);
  },

  removeWishlistItem(userId, productId) {
    db.prepare('DELETE FROM user_wishlists WHERE user_id = ? AND product_id = ?').run(
      Number(userId),
      Number(productId)
    );
    return this.getWishlist(Number(userId));
  },

  syncWishlist(userId, productIds = [], mode = 'merge') {
    const uid = Number(userId);
    const cleanIds = Array.from(
      new Set(
        (Array.isArray(productIds) ? productIds : [])
          .map((x) => Number(x))
          .filter((n) => Number.isFinite(n) && n > 0)
      )
    );

    db.exec('BEGIN');
    try {
      if (mode === 'replace') {
        if (cleanIds.length === 0) {
          db.prepare('DELETE FROM user_wishlists WHERE user_id = ?').run(uid);
        } else {
          const placeholders = cleanIds.map(() => '?').join(',');
          db.prepare(
            `DELETE FROM user_wishlists WHERE user_id = ? AND product_id NOT IN (${placeholders})`
          ).run(uid, ...cleanIds);
        }
      }

      const upsert = db.prepare(`
        INSERT INTO user_wishlists (user_id, product_id, product_snapshot_json, created_at)
        VALUES (?, ?, ?, datetime('now'))
        ON CONFLICT(user_id, product_id) DO NOTHING
      `);

      for (const pid of cleanIds) {
        const dbProd = db.prepare('SELECT * FROM products WHERE id = ?').get(pid);
        const snap = dbProd
          ? {
              name: dbProd.name,
              brand: dbProd.brand,
              category: dbProd.category,
              price: Number(dbProd.price),
              originalPrice: Number(dbProd.original_price ?? dbProd.price),
              image: dbProd.image,
            }
          : { name: `Product #${pid}`, brand: 'AUREXA', image: '/images/hero-obsidian.jpg' };
        upsert.run(uid, pid, JSON.stringify(snap));
      }

      db.exec('COMMIT');
      return this.getWishlist(uid);
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },

  changePassword(id, currentPassword, newPassword) {
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id));
    if (!existing) {
      return { ok: false, status: 404, error: 'Account not found' };
    }
    if (!bcrypt.compareSync(String(currentPassword || ''), existing.password_hash)) {
      return { ok: false, status: 401, error: 'Current password is incorrect' };
    }
    if (bcrypt.compareSync(String(newPassword), existing.password_hash)) {
      return {
        ok: false,
        status: 400,
        error: 'New password must be different from your current password',
      };
    }

    const nextHash = bcrypt.hashSync(String(newPassword), BCRYPT_ROUNDS);
    db.prepare(`
      UPDATE users
      SET password_hash = ?, token_version = COALESCE(token_version, 0) + 1
      WHERE id = ?
    `).run(nextHash, Number(id));

    return { ok: true, user: this.findAuthRecordById(id) };
  },

  incrementTokenVersion(id) {
    db.prepare(
      'UPDATE users SET token_version = COALESCE(token_version, 0) + 1 WHERE id = ?'
    ).run(Number(id));
    return this.findAuthRecordById(id);
  },

  /**
   * Generates a 256-bit cryptographically secure single-use reset token,
   * storing ONLY its SHA-256 hash in SQLite with a 15-minute expiration.
   * The raw token is returned strictly to the internal server caller for out-of-band delivery
   * and must NEVER be sent in an HTTP API response.
   */
  issuePasswordResetToken(userId) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashResetToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS).toISOString();

    db.exec('BEGIN');
    try {
      // Invalidate any prior unused reset tokens for this account
      db.prepare(
        "UPDATE password_reset_tokens SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL"
      ).run(Number(userId));

      db.prepare(`
        INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, used_at)
        VALUES (?, ?, ?, NULL)
      `).run(Number(userId), tokenHash, expiresAt);

      db.exec('COMMIT');
      return { rawToken, expiresAt };
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },

  verifyPasswordResetToken(rawToken) {
    if (!rawToken || typeof rawToken !== 'string' || rawToken.trim().length < 32) {
      return { valid: false, error: 'Invalid or expired password reset link' };
    }
    const tokenHash = hashResetToken(rawToken.trim());
    const row = db
      .prepare(
        `SELECT prt.*, u.active, u.email
         FROM password_reset_tokens prt
         JOIN users u ON u.id = prt.user_id
         WHERE prt.token_hash = ?`
      )
      .get(tokenHash);

    if (!row || row.used_at !== null) {
      return { valid: false, error: 'This password reset link is invalid or has already been used' };
    }
    if (!row.active) {
      return { valid: false, error: 'This account is suspended' };
    }
    if (new Date(row.expires_at).getTime() <= Date.now()) {
      return { valid: false, error: 'This password reset link has expired. Please request a new one.' };
    }

    return { valid: true, userId: row.user_id, expiresAt: row.expires_at };
  },

  consumePasswordResetToken(rawToken, newPassword) {
    const check = this.verifyPasswordResetToken(rawToken);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }

    const tokenHash = hashResetToken(rawToken.trim());
    const nextHash = bcrypt.hashSync(String(newPassword), BCRYPT_ROUNDS);

    db.exec('BEGIN');
    try {
      const updateRes = db
        .prepare(
          "UPDATE password_reset_tokens SET used_at = datetime('now') WHERE token_hash = ? AND used_at IS NULL"
        )
        .run(tokenHash);

      if (!updateRes.changes) {
        db.exec('ROLLBACK');
        return { ok: false, error: 'This password reset link has already been used' };
      }

      db.prepare(`
        UPDATE users
        SET password_hash = ?, token_version = COALESCE(token_version, 0) + 1
        WHERE id = ?
      `).run(nextHash, Number(check.userId));

      db.exec('COMMIT');
      return { ok: true };
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },

  listAllWithStats({ search = '', status = 'all', role = 'all' } = {}) {
    let where = 'WHERE 1=1';
    const params = [];
    if (role && role !== 'all') {
      where += ' AND u.role = ?';
      params.push(String(role));
    }
    if (status === 'active') {
      where += ' AND u.active = 1';
    } else if (status === 'suspended' || status === 'inactive') {
      where += ' AND u.active = 0';
    }
    if (search && String(search).trim()) {
      const q = `%${String(search).trim().toLowerCase()}%`;
      where +=
        ' AND (LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(COALESCE(u.phone, \'\')) LIKE ?)';
      params.push(q, q, q);
    }

    const rows = db
      .prepare(`
        SELECT u.*,
          (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id OR (o.user_id IS NULL AND LOWER(o.customer_email) = LOWER(u.email))) AS order_count,
          (SELECT COALESCE(SUM(o.total), 0) FROM orders o WHERE (o.user_id = u.id OR (o.user_id IS NULL AND LOWER(o.customer_email) = LOWER(u.email))) AND o.status != 'cancelled') AS total_spent
        FROM users u
        ${where}
        ORDER BY u.id DESC
      `)
      .all(...params);

    return rows.map((r) => ({
      ...formatUser(r),
      orderCount: Number(r.order_count),
      totalSpent: Math.round(Number(r.total_spent) * 100) / 100,
    }));
  },

  countOrdersForUser(id) {
    const user = this.findById(id);
    if (!user) return 0;
    const row = db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM orders WHERE user_id = ? OR (user_id IS NULL AND LOWER(customer_email) = LOWER(?))'
      )
      .get(Number(id), String(user.email || ''));
    return Number(row?.cnt || 0);
  },

  updateByAdmin(id, { active, role }) {
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id));
    if (!existing) return null;
    const nextActive = active !== undefined ? (active ? 1 : 0) : existing.active;
    const nextRole = role || existing.role;
    const bumpVersion = nextActive === 0 || nextRole !== existing.role ? 1 : 0;
    db.prepare(
      'UPDATE users SET active = ?, role = ?, token_version = COALESCE(token_version, 0) + ? WHERE id = ?'
    ).run(nextActive, nextRole, bumpVersion, Number(id));
    return this.findById(id);
  },

  deleteById(id) {
    return db.prepare('DELETE FROM users WHERE id = ?').run(Number(id));
  },
};
