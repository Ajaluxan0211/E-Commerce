import bcrypt from 'bcryptjs';
import db from '../config/database.js';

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
    active: row.active === undefined ? true : Boolean(row.active),
    createdAt: row.created_at,
  };
}

export const UserModel = {
  findByEmailWithHash(email) {
    return db
      .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)')
      .get(String(email).trim());
  },

  findById(id) {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id));
    return formatUser(row);
  },

  create({ name, email, password, role = 'customer', phone = '', address = '', city = '' }) {
    const hash = bcrypt.hashSync(String(password), 10);
    const normalizedEmail = String(email).trim().toLowerCase();
    const res = db
      .prepare(
        'INSERT INTO users (name, email, password_hash, role, phone, address, city, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
      )
      .run(
        String(name).trim(),
        normalizedEmail,
        hash,
        role,
        String(phone).trim(),
        String(address).trim(),
        String(city).trim()
      );
    return this.findById(res.lastInsertRowid);
  },

  updateProfile(id, { name, phone, address, city, newPassword }) {
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id));
    if (!existing) return null;

    const nextHash =
      newPassword && String(newPassword).length >= 6
        ? bcrypt.hashSync(String(newPassword), 10)
        : existing.password_hash;

    db.prepare(`
      UPDATE users
      SET name = ?, phone = ?, address = ?, city = ?, password_hash = ?
      WHERE id = ?
    `).run(
      name !== undefined ? String(name).trim() : existing.name,
      phone !== undefined ? String(phone).trim() : existing.phone,
      address !== undefined ? String(address).trim() : existing.address,
      city !== undefined ? String(city).trim() : existing.city,
      nextHash,
      Number(id)
    );

    return this.findById(id);
  },

  listAllWithStats() {
    const rows = db
      .prepare(`
        SELECT u.*,
          (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id OR LOWER(o.customer_email) = LOWER(u.email)) AS order_count,
          (SELECT COALESCE(SUM(o.total), 0) FROM orders o WHERE (o.user_id = u.id OR LOWER(o.customer_email) = LOWER(u.email)) AND o.status != 'cancelled') AS total_spent
        FROM users u
        ORDER BY u.id ASC
      `)
      .all();

    return rows.map((r) => ({
      ...formatUser(r),
      orderCount: Number(r.order_count),
      totalSpent: Math.round(Number(r.total_spent) * 100) / 100,
    }));
  },

  updateByAdmin(id, { active, role }) {
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id));
    if (!existing) return null;
    const nextActive = active !== undefined ? (active ? 1 : 0) : existing.active;
    const nextRole = role || existing.role;
    db.prepare('UPDATE users SET active = ?, role = ? WHERE id = ?').run(
      nextActive,
      nextRole,
      Number(id)
    );
    return this.findById(id);
  },

  deleteById(id) {
    return db.prepare('DELETE FROM users WHERE id = ?').run(Number(id));
  },
};
