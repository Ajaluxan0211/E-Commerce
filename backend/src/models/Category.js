import db from '../config/database.js';

function slugify(str) {
  return String(str)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatCategoryRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    description: r.description || '',
    icon: r.icon || 'Tag',
    image: r.image || '',
    active: r.active === undefined ? true : Boolean(r.active),
    productCount: r.product_count !== undefined ? Number(r.product_count) : 0,
    activeProductCount:
      r.active_product_count !== undefined
        ? Number(r.active_product_count)
        : Number(r.product_count || 0),
    totalStock: r.total_stock !== undefined ? Number(r.total_stock) : 0,
    createdAt: r.created_at,
  };
}

export const CategoryModel = {
  async findAll({ includeInactive = false } = {}) {
    const whereClause = includeInactive ? '' : 'WHERE COALESCE(c.active, 1) = 1';
    const rows = await db.all(`
      SELECT c.*,
        (SELECT COUNT(*) FROM products p WHERE LOWER(p.category) = LOWER(c.name)) AS product_count,
        (SELECT COUNT(*) FROM products p WHERE LOWER(p.category) = LOWER(c.name) AND COALESCE(p.archived, 0) = 0) AS active_product_count,
        (SELECT COALESCE(SUM(p.stock), 0) FROM products p WHERE LOWER(p.category) = LOWER(c.name) AND COALESCE(p.archived, 0) = 0) AS total_stock
      FROM categories c
      ${whereClause}
      ORDER BY c.id ASC
    `);

    return rows.map(formatCategoryRow);
  },

  async findById(id) {
    const r = await db.get(
      `
        SELECT c.*,
          (SELECT COUNT(*) FROM products p WHERE LOWER(p.category) = LOWER(c.name)) AS product_count,
          (SELECT COUNT(*) FROM products p WHERE LOWER(p.category) = LOWER(c.name) AND COALESCE(p.archived, 0) = 0) AS active_product_count,
          (SELECT COALESCE(SUM(p.stock), 0) FROM products p WHERE LOWER(p.category) = LOWER(c.name) AND COALESCE(p.archived, 0) = 0) AS total_stock
        FROM categories c
        WHERE c.id = ?
      `,
      Number(id)
    );
    return formatCategoryRow(r);
  },

  async countDependentProducts(categoryName) {
    const row = await db.get(
      'SELECT COUNT(*) AS cnt FROM products WHERE LOWER(category) = LOWER(?)',
      String(categoryName || '').trim()
    );
    return Number(row?.cnt || 0);
  },

  async create({ name, description = '', icon = 'Tag', image = '', active = true }) {
    const cleanName = String(name).trim();
    const slug = slugify(cleanName);
    if (!slug) {
      throw new Error('Category name must contain valid alphanumeric characters');
    }
    const res = await db.run(
      'INSERT INTO categories (name, slug, description, icon, image, active) VALUES (?, ?, ?, ?, ?, ?)',
      cleanName,
      slug,
      String(description || '').trim(),
      String(icon || 'Tag').trim(),
      String(image || '').trim(),
      active === false ? 0 : 1
    );
    return this.findById(res.lastInsertRowid);
  },

  async update(id, { name, description, icon, image, active }) {
    const existing = await this.findById(id);
    if (!existing) return null;

    const nextName =
      name !== undefined && String(name).trim() ? String(name).trim() : existing.name;
    const nextSlug = slugify(nextName);
    if (!nextSlug) {
      throw new Error('Category name must contain valid alphanumeric characters');
    }
    const nextDesc =
      description !== undefined ? String(description).trim() : existing.description;
    const nextIcon =
      icon !== undefined && String(icon).trim() ? String(icon).trim() : existing.icon;
    const nextImage = image !== undefined ? String(image).trim() : existing.image;
    const nextActive = active !== undefined ? (active ? 1 : 0) : existing.active ? 1 : 0;

    await db.transaction(async (tx) => {
      await tx.run(
        'UPDATE categories SET name = ?, slug = ?, description = ?, icon = ?, image = ?, active = ? WHERE id = ?',
        nextName,
        nextSlug,
        nextDesc,
        nextIcon,
        nextImage,
        nextActive,
        Number(id)
      );

      if (nextName.toLowerCase() !== existing.name.toLowerCase() || nextName !== existing.name) {
        await tx.run(
          'UPDATE products SET category = ? WHERE LOWER(category) = LOWER(?)',
          nextName,
          existing.name
        );
      }
    });

    return this.findById(id);
  },

  async delete(id) {
    const existing = await this.findById(id);
    if (!existing) return null;

    const depCount = await this.countDependentProducts(existing.name);
    if (depCount > 0) {
      const depErr = new Error(
        `Cannot delete category "${existing.name}" because ${depCount} product(s) belong to it. Reassign those products or archive the category instead.`
      );
      depErr.status = 409;
      depErr.dependentProducts = depCount;
      throw depErr;
    }

    await db.run('DELETE FROM categories WHERE id = ?', Number(id));
    return existing;
  },
};
