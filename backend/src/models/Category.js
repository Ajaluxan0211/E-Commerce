import db from '../config/database.js';

function slugify(str) {
  return String(str)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const CategoryModel = {
  findAll() {
    const rows = db
      .prepare(`
        SELECT c.*,
          (SELECT COUNT(*) FROM products p WHERE LOWER(p.category) = LOWER(c.name)) AS product_count,
          (SELECT COALESCE(SUM(p.stock), 0) FROM products p WHERE LOWER(p.category) = LOWER(c.name)) AS total_stock
        FROM categories c
        ORDER BY c.id ASC
      `)
      .all();

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      description: r.description,
      icon: r.icon,
      productCount: Number(r.product_count),
      totalStock: Number(r.total_stock),
      createdAt: r.created_at,
    }));
  },

  findById(id) {
    const r = db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(id));
    if (!r) return null;
    return {
      id: r.id,
      name: r.name,
      slug: r.slug,
      description: r.description,
      icon: r.icon,
      createdAt: r.created_at,
    };
  },

  create({ name, description = '', icon = 'Tag' }) {
    const cleanName = String(name).trim();
    const slug = slugify(cleanName);
    const res = db
      .prepare('INSERT INTO categories (name, slug, description, icon) VALUES (?, ?, ?, ?)')
      .run(cleanName, slug, String(description).trim(), String(icon).trim());
    return this.findById(res.lastInsertRowid);
  },

  update(id, { name, description, icon }) {
    const existing = this.findById(id);
    if (!existing) return null;
    const nextName = name ? String(name).trim() : existing.name;
    const nextSlug = slugify(nextName);
    const nextDesc = description !== undefined ? String(description).trim() : existing.description;
    const nextIcon = icon ? String(icon).trim() : existing.icon;

    db.exec('BEGIN');
    try {
      db.prepare(
        'UPDATE categories SET name = ?, slug = ?, description = ?, icon = ? WHERE id = ?'
      ).run(nextName, nextSlug, nextDesc, nextIcon, Number(id));

      if (nextName !== existing.name) {
        db.prepare('UPDATE products SET category = ? WHERE category = ?').run(
          nextName,
          existing.name
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return this.findById(id);
  },

  delete(id) {
    const existing = this.findById(id);
    if (!existing) return null;
    db.prepare('DELETE FROM categories WHERE id = ?').run(Number(id));
    return existing;
  },
};
