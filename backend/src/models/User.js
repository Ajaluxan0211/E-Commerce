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
  async findByEmailWithHash(email) {
    return db.get('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', String(email || '').trim());
  },

  async findById(id) {
    const row = await db.get('SELECT * FROM users WHERE id = ?', Number(id));
    return formatUser(row);
  },

  async findAuthRecordById(id) {
    const row = await db.get('SELECT * FROM users WHERE id = ?', Number(id));
    if (!row) return null;
    return {
      ...formatUser(row),
      tokenVersion: Number(row.token_version || 0),
    };
  },

  async create({ name, email, password, role = 'customer', phone = '', address = '', city = '' }) {
    const hash = bcrypt.hashSync(String(password), BCRYPT_ROUNDS);
    const normalizedEmail = String(email).trim().toLowerCase();
    // Public registration callers pass 'customer'; guard against accidental role escalation
    const safeRole = role === 'admin' ? 'admin' : 'customer';
    const res = await db.run(
      'INSERT INTO users (name, email, password_hash, role, phone, address, city, active, token_version) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)',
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

  async updateProfile(id, { name, email, phone, address, city, avatarUrl }) {
    const existing = await db.get('SELECT * FROM users WHERE id = ?', Number(id));
    if (!existing) return null;

    const nextEmail =
      email !== undefined ? String(email).trim().toLowerCase() : existing.email;

    await db.run(
      `
        UPDATE users
        SET name = ?, email = ?, phone = ?, address = ?, city = ?, avatar_url = ?
        WHERE id = ?
      `,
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
  async listAddresses(userId) {
    const rows = await db.all(
      'SELECT * FROM user_addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC',
      Number(userId)
    );
    return rows.map(formatAddress);
  },

  async findAddressById(addressId) {
    const row = await db.get('SELECT * FROM user_addresses WHERE id = ?', Number(addressId));
    return formatAddress(row);
  },

  async createAddress(userId, payload) {
    const uid = Number(userId);
    const existingCountRow = await db.get(
      'SELECT COUNT(*) AS cnt FROM user_addresses WHERE user_id = ?',
      uid
    );
    const existingCount = Number(existingCountRow?.cnt || 0);
    const makeDefault = existingCount === 0 || Boolean(payload.isDefault);

    const newAddrId = await db.transaction(async (tx) => {
      if (makeDefault) {
        await tx.run('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?', uid);
      }

      const res = await tx.run(
        `
          INSERT INTO user_addresses (
            user_id, label, full_name, phone, address_line1, address_line2,
            city, district, postal_code, country, is_default, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        `,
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
        await tx.run(
          'UPDATE users SET address = ?, city = ? WHERE id = ?',
          String(payload.addressLine1).trim(),
          String(payload.city).trim(),
          uid
        );
      }

      return Number(res.lastInsertRowid);
    });

    return this.findAddressById(newAddrId);
  },

  async updateAddress(userId, addressId, payload) {
    const uid = Number(userId);
    const aid = Number(addressId);
    const existing = await db.get(
      'SELECT * FROM user_addresses WHERE id = ? AND user_id = ?',
      aid,
      uid
    );
    if (!existing) return null;

    const totalRow = await db.get(
      'SELECT COUNT(*) AS cnt FROM user_addresses WHERE user_id = ?',
      uid
    );
    const totalForUser = Number(totalRow?.cnt || 0);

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

    await db.transaction(async (tx) => {
      if (makeDefault) {
        await tx.run('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?', uid);
      }

      await tx.run(
        `
          UPDATE user_addresses
          SET label = ?, full_name = ?, phone = ?, address_line1 = ?, address_line2 = ?,
              city = ?, district = ?, postal_code = ?, country = ?, is_default = ?,
              updated_at = datetime('now')
          WHERE id = ? AND user_id = ?
        `,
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
        await tx.run('UPDATE users SET address = ?, city = ? WHERE id = ?', nextLine1, nextCity, uid);
      }
    });

    return this.findAddressById(aid);
  },

  async setDefaultAddress(userId, addressId) {
    const uid = Number(userId);
    const aid = Number(addressId);
    const existing = await db.get(
      'SELECT * FROM user_addresses WHERE id = ? AND user_id = ?',
      aid,
      uid
    );
    if (!existing) return null;

    await db.transaction(async (tx) => {
      await tx.run('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?', uid);
      await tx.run(
        "UPDATE user_addresses SET is_default = 1, updated_at = datetime('now') WHERE id = ? AND user_id = ?",
        aid,
        uid
      );
      await tx.run(
        'UPDATE users SET address = ?, city = ? WHERE id = ?',
        existing.address_line1,
        existing.city,
        uid
      );
    });

    return this.listAddresses(uid);
  },

  async deleteAddress(userId, addressId) {
    const uid = Number(userId);
    const aid = Number(addressId);
    const existing = await db.get(
      'SELECT * FROM user_addresses WHERE id = ? AND user_id = ?',
      aid,
      uid
    );
    if (!existing) return false;

    await db.transaction(async (tx) => {
      await tx.run('DELETE FROM user_addresses WHERE id = ? AND user_id = ?', aid, uid);
      if (existing.is_default) {
        const fallback = await tx.get(
          'SELECT * FROM user_addresses WHERE user_id = ? ORDER BY id DESC LIMIT 1',
          uid
        );
        if (fallback) {
          await tx.run('UPDATE user_addresses SET is_default = 1 WHERE id = ?', fallback.id);
          await tx.run(
            'UPDATE users SET address = ?, city = ? WHERE id = ?',
            fallback.address_line1,
            fallback.city,
            uid
          );
        }
      }
    });

    return true;
  },

  // ==================== BACKEND-SYNCHRONIZED WISHLIST ====================
  async getWishlist(userId) {
    const uid = Number(userId);
    const rows = await db.all(
      `
        SELECT uw.product_id AS wl_product_id,
               uw.product_snapshot_json,
               uw.created_at AS wl_added_at,
               p.*
        FROM user_wishlists uw
        LEFT JOIN products p ON p.id = uw.product_id
        WHERE uw.user_id = ?
        ORDER BY uw.created_at DESC, uw.rowid DESC
      `,
      uid
    );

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
        const isArchived = Boolean(r.archived);
        const stock = isArchived ? 0 : Number(r.stock || 0);
        const inStock = !isArchived && Boolean(r.in_stock) && stock > 0;
        return {
          id: Number(r.id),
          name: r.name,
          brand: r.brand,
          category: r.category,
          badge: isArchived ? 'Unavailable' : r.badge,
          badgeColor: isArchived ? 'bg-rose-500/80 text-white' : r.badge_color,
          rating: Number(r.rating || 4.8),
          reviews: Number(r.reviews || 0),
          price: Number(r.price),
          originalPrice: Number(r.original_price ?? r.price),
          stock,
          inStock,
          available: !isArchived,
          image: r.image,
          colors,
          addedAt: r.wl_added_at,
        };
      }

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

  async addWishlistItem(userId, productId, clientSnapshot = {}) {
    const uid = Number(userId);
    const pid = Number(productId);
    if (!Number.isFinite(pid) || pid <= 0) {
      throw new Error('Valid productId is required');
    }

    const dbProd = await db.get('SELECT * FROM products WHERE id = ?', pid);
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

    await db.run(
      `
        INSERT INTO user_wishlists (user_id, product_id, product_snapshot_json, created_at)
        VALUES (?, ?, ?, datetime('now'))
        ON CONFLICT(user_id, product_id) DO UPDATE SET
          product_snapshot_json = excluded.product_snapshot_json
      `,
      uid,
      pid,
      JSON.stringify(snapshot)
    );

    return this.getWishlist(uid);
  },

  async removeWishlistItem(userId, productId) {
    await db.run(
      'DELETE FROM user_wishlists WHERE user_id = ? AND product_id = ?',
      Number(userId),
      Number(productId)
    );
    return this.getWishlist(Number(userId));
  },

  async syncWishlist(userId, productIds = [], mode = 'merge') {
    const uid = Number(userId);
    const cleanIds = Array.from(
      new Set(
        (Array.isArray(productIds) ? productIds : [])
          .map((x) => Number(x))
          .filter((n) => Number.isFinite(n) && n > 0)
      )
    );

    await db.transaction(async (tx) => {
      if (mode === 'replace') {
        if (cleanIds.length === 0) {
          await tx.run('DELETE FROM user_wishlists WHERE user_id = ?', uid);
        } else {
          const placeholders = cleanIds.map(() => '?').join(',');
          await tx.run(
            `DELETE FROM user_wishlists WHERE user_id = ? AND product_id NOT IN (${placeholders})`,
            uid,
            ...cleanIds
          );
        }
      }

      for (const pid of cleanIds) {
        const dbProd = await tx.get('SELECT * FROM products WHERE id = ?', pid);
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

        await tx.run(
          `
            INSERT INTO user_wishlists (user_id, product_id, product_snapshot_json, created_at)
            VALUES (?, ?, ?, datetime('now'))
            ON CONFLICT(user_id, product_id) DO NOTHING
          `,
          uid,
          pid,
          JSON.stringify(snap)
        );
      }
    });

    return this.getWishlist(uid);
  },

  async changePassword(id, currentPassword, newPassword) {
    const existing = await db.get('SELECT * FROM users WHERE id = ?', Number(id));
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
    await db.run(
      `
        UPDATE users
        SET password_hash = ?, token_version = COALESCE(token_version, 0) + 1
        WHERE id = ?
      `,
      nextHash,
      Number(id)
    );

    return { ok: true, user: await this.findAuthRecordById(id) };
  },

  async incrementTokenVersion(id) {
    await db.run(
      'UPDATE users SET token_version = COALESCE(token_version, 0) + 1 WHERE id = ?',
      Number(id)
    );
    return this.findAuthRecordById(id);
  },

  async issuePasswordResetToken(userId) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashResetToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS).toISOString();

    await db.transaction(async (tx) => {
      await tx.run(
        "UPDATE password_reset_tokens SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL",
        Number(userId)
      );
      await tx.run(
        `
          INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, used_at)
          VALUES (?, ?, ?, NULL)
        `,
        Number(userId),
        tokenHash,
        expiresAt
      );
    });

    return { rawToken, expiresAt };
  },

  async verifyPasswordResetToken(rawToken) {
    if (!rawToken || typeof rawToken !== 'string' || rawToken.trim().length < 32) {
      return { valid: false, error: 'Invalid or expired password reset link' };
    }
    const tokenHash = hashResetToken(rawToken.trim());
    const row = await db.get(
      `SELECT prt.*, u.active, u.email
       FROM password_reset_tokens prt
       JOIN users u ON u.id = prt.user_id
       WHERE prt.token_hash = ?`,
      tokenHash
    );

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

  async consumePasswordResetToken(rawToken, newPassword) {
    const check = await this.verifyPasswordResetToken(rawToken);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }

    const tokenHash = hashResetToken(rawToken.trim());
    const nextHash = bcrypt.hashSync(String(newPassword), BCRYPT_ROUNDS);

    const consumed = await db.transaction(async (tx) => {
      const updateRes = await tx.run(
        "UPDATE password_reset_tokens SET used_at = datetime('now') WHERE token_hash = ? AND used_at IS NULL",
        tokenHash
      );

      if (!updateRes.changes) {
        return false;
      }

      await tx.run(
        `
          UPDATE users
          SET password_hash = ?, token_version = COALESCE(token_version, 0) + 1
          WHERE id = ?
        `,
        nextHash,
        Number(check.userId)
      );
      return true;
    });

    if (!consumed) {
      return { ok: false, error: 'This password reset link has already been used' };
    }
    return { ok: true };
  },

  async listAllWithStats({ search = '', status = 'all', role = 'all' } = {}) {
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
        " AND (LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(COALESCE(u.phone, '')) LIKE ?)";
      params.push(q, q, q);
    }

    const rows = await db.all(
      `
        SELECT u.*,
          (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id OR (o.user_id IS NULL AND LOWER(o.customer_email) = LOWER(u.email))) AS order_count,
          (SELECT COALESCE(SUM(o.total), 0) FROM orders o WHERE (o.user_id = u.id OR (o.user_id IS NULL AND LOWER(o.customer_email) = LOWER(u.email))) AND o.status != 'cancelled') AS total_spent
        FROM users u
        ${where}
        ORDER BY u.id DESC
      `,
      ...params
    );

    return rows.map((r) => ({
      ...formatUser(r),
      orderCount: Number(r.order_count),
      totalSpent: Math.round(Number(r.total_spent) * 100) / 100,
    }));
  },

  async countOrdersForUser(id) {
    const user = await this.findById(id);
    if (!user) return 0;
    const row = await db.get(
      'SELECT COUNT(*) AS cnt FROM orders WHERE user_id = ? OR (user_id IS NULL AND LOWER(customer_email) = LOWER(?))',
      Number(id),
      String(user.email || '')
    );
    return Number(row?.cnt || 0);
  },

  async updateByAdmin(id, { active, role }) {
    const existing = await db.get('SELECT * FROM users WHERE id = ?', Number(id));
    if (!existing) return null;
    const nextActive = active !== undefined ? (active ? 1 : 0) : existing.active;
    const nextRole = role || existing.role;
    const bumpVersion = nextActive === 0 || nextRole !== existing.role ? 1 : 0;
    await db.run(
      'UPDATE users SET active = ?, role = ?, token_version = COALESCE(token_version, 0) + ? WHERE id = ?',
      nextActive,
      nextRole,
      bumpVersion,
      Number(id)
    );
    return this.findById(id);
  },

  async deleteById(id) {
    return db.run('DELETE FROM users WHERE id = ?', Number(id));
  },
};
