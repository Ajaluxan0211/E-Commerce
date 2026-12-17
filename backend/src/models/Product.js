import db from '../config/database.js';

export const BADGE_COLORS = {
  Pro: 'bg-sky-500/90 text-white',
  New: 'bg-cyan-500/90 text-slate-950',
  Eco: 'bg-emerald-500/90 text-slate-950',
  Hot: 'bg-rose-500/90 text-white',
  Limited: 'bg-red-600/90 text-white',
  Sale: 'bg-emerald-600/90 text-white',
  Flagship: 'bg-[#b4f02e] text-slate-950',
};

export function formatProduct(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    brand: row.brand,
    badge: row.badge,
    badgeColor: row.badge_color,
    rating: Number(row.rating),
    reviews: Number(row.reviews),
    price: Number(row.price),
    originalPrice: Number(row.original_price),
    stock: Number(row.stock),
    inStock: Boolean(row.in_stock) && Number(row.stock) > 0,
    featuredScore: Number(row.featured_score),
    description: row.description,
    image: row.image,
    specs: JSON.parse(row.specs_json || '[]'),
    colors: JSON.parse(row.colors_json || '["#17191f"]'),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const ProductModel = {
  findAll({ category, brand, search } = {}) {
    let sql = 'SELECT * FROM products WHERE 1=1';
    const params = [];

    if (category && category !== 'All Categories') {
      sql += ' AND category = ?';
      params.push(String(category));
    }
    if (brand) {
      sql += ' AND brand = ?';
      params.push(String(brand));
    }
    if (search) {
      sql += ' AND (LOWER(name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(brand) LIKE ?)';
      const q = `%${String(search).toLowerCase()}%`;
      params.push(q, q, q);
    }

    sql += ' ORDER BY featured_score DESC, id DESC';
    return db.prepare(sql).all(...params).map(formatProduct);
  },

  findById(id) {
    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(id));
    return formatProduct(row);
  },

  create(payload) {
    const {
      name,
      category = 'Electronics',
      brand = 'TechPro',
      badge = 'New',
      badgeColor,
      rating = 4.9,
      reviews = 1,
      price,
      originalPrice,
      stock = 20,
      featuredScore = 90,
      description = '',
      image = '/images/hero-obsidian.jpg',
      specs = [],
      colors = ['#17191f'],
    } = payload;

    const numPrice = Number(price);
    const numOrig =
      originalPrice !== undefined && originalPrice !== '' && !Number.isNaN(Number(originalPrice))
        ? Number(originalPrice)
        : Math.round(numPrice * 1.25 * 100) / 100;
    const numStock = Math.max(0, Number(stock) || 0);
    const resolvedBadgeColor = badgeColor || BADGE_COLORS[badge] || BADGE_COLORS.New;

    const parsedSpecs = Array.isArray(specs)
      ? specs
      : String(specs || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    const parsedColors = Array.isArray(colors)
      ? colors
      : String(colors || '#17191f')
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean);

    const res = db
      .prepare(`
        INSERT INTO products (
          name, category, brand, badge, badge_color, rating, reviews,
          price, original_price, stock, in_stock, featured_score,
          description, image, specs_json, colors_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        String(name).trim(),
        String(category).trim(),
        String(brand).trim(),
        String(badge).trim(),
        resolvedBadgeColor,
        Number(rating) || 4.8,
        Number(reviews) || 0,
        numPrice,
        numOrig,
        numStock,
        numStock > 0 ? 1 : 0,
        Number(featuredScore) || 88,
        String(description).trim(),
        String(image).trim() || '/images/hero-obsidian.jpg',
        JSON.stringify(parsedSpecs),
        JSON.stringify(parsedColors.length ? parsedColors : ['#17191f'])
      );

    return this.findById(res.lastInsertRowid);
  },

  update(id, payload) {
    const current = this.findById(id);
    if (!current) return null;

    const {
      name = current.name,
      category = current.category,
      brand = current.brand,
      badge = current.badge,
      badgeColor,
      rating = current.rating,
      reviews = current.reviews,
      price = current.price,
      originalPrice = current.originalPrice,
      stock = current.stock,
      featuredScore = current.featuredScore,
      description = current.description,
      image = current.image,
      specs = current.specs,
      colors = current.colors,
    } = payload;

    const numStock = Math.max(0, Number(stock));
    const resolvedBadgeColor =
      badgeColor ||
      (badge !== current.badge ? BADGE_COLORS[badge] : current.badgeColor) ||
      BADGE_COLORS.New;

    const parsedSpecs = Array.isArray(specs)
      ? specs
      : String(specs || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    const parsedColors = Array.isArray(colors)
      ? colors
      : String(colors || '')
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean);

    db.prepare(`
      UPDATE products SET
        name = ?, category = ?, brand = ?, badge = ?, badge_color = ?,
        rating = ?, reviews = ?, price = ?, original_price = ?,
        stock = ?, in_stock = ?, featured_score = ?, description = ?,
        image = ?, specs_json = ?, colors_json = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      String(name).trim(),
      String(category).trim(),
      String(brand).trim(),
      String(badge).trim(),
      resolvedBadgeColor,
      Number(rating),
      Number(reviews),
      Number(price),
      Number(originalPrice),
      numStock,
      numStock > 0 ? 1 : 0,
      Number(featuredScore),
      String(description).trim(),
      String(image).trim(),
      JSON.stringify(parsedSpecs),
      JSON.stringify(parsedColors.length ? parsedColors : ['#17191f']),
      Number(id)
    );

    return this.findById(id);
  },

  delete(id) {
    const existing = this.findById(id);
    if (!existing) return null;
    db.prepare('DELETE FROM products WHERE id = ?').run(Number(id));
    return existing;
  },
};
