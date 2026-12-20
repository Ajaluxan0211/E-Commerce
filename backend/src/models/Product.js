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

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function normalizeVariations(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const out = {};
  for (const key of ['sizes', 'models', 'storage']) {
    const val = raw[key];
    if (Array.isArray(val)) {
      const cleaned = val.map((x) => String(x).trim()).filter(Boolean);
      if (cleaned.length > 0) out[key] = cleaned;
    } else if (typeof val === 'string' && val.trim()) {
      const cleaned = val
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      if (cleaned.length > 0) out[key] = cleaned;
    }
  }
  return out;
}

export function formatProduct(row) {
  if (!row) return null;
  const archived = Boolean(row.archived);
  const stock = Number(row.stock || 0);
  const imagesArr = safeJsonParse(row.images_json, []);
  const primaryImage = row.image || imagesArr[0] || '/images/hero-obsidian.jpg';
  const gallery = imagesArr.length > 0 ? imagesArr : [primaryImage];

  return {
    id: row.id,
    sku: row.sku || `AUX-SKU-${String(row.id).padStart(4, '0')}`,
    name: row.name,
    category: row.category,
    brand: row.brand,
    badge: row.badge,
    badgeColor: row.badge_color,
    rating: Number(row.rating),
    reviews: Number(row.reviews),
    price: Number(row.price),
    originalPrice: Number(row.original_price),
    stock,
    inStock: !archived && Boolean(row.in_stock) && stock > 0,
    archived,
    featuredScore: Number(row.featured_score),
    description: row.description,
    image: primaryImage,
    images: gallery,
    specs: safeJsonParse(row.specs_json, []),
    colors: safeJsonParse(row.colors_json, ['#17191f']),
    variations: safeJsonParse(row.variations_json, {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const ProductModel = {
  findAll({ category, brand, search, includeArchived = false } = {}) {
    let sql = 'SELECT * FROM products WHERE 1=1';
    const params = [];

    if (!includeArchived) {
      sql += ' AND COALESCE(archived, 0) = 0';
    }
    if (category && category !== 'All Categories') {
      sql += ' AND category = ?';
      params.push(String(category));
    }
    if (brand) {
      sql += ' AND brand = ?';
      params.push(String(brand));
    }
    if (search) {
      sql +=
        ' AND (LOWER(name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(brand) LIKE ? OR LOWER(COALESCE(sku, \'\')) LIKE ?)';
      const q = `%${String(search).toLowerCase()}%`;
      params.push(q, q, q, q);
    }

    sql += ' ORDER BY featured_score DESC, id DESC';
    return db.prepare(sql).all(...params).map(formatProduct);
  },

  findById(id, { includeArchived = false } = {}) {
    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(id));
    if (!row) return null;
    if (!includeArchived && row.archived) return null;
    return formatProduct(row);
  },

  findBySku(sku, excludeId = null) {
    const clean = String(sku || '').trim();
    if (!clean) return null;
    const row =
      excludeId !== null
        ? db
            .prepare('SELECT * FROM products WHERE UPPER(sku) = UPPER(?) AND id != ?')
            .get(clean, Number(excludeId))
        : db.prepare('SELECT * FROM products WHERE UPPER(sku) = UPPER(?)').get(clean);
    return formatProduct(row);
  },

  create(payload, adminUser = null) {
    const {
      sku,
      name,
      category = 'Electronics',
      brand = 'TechPro',
      badge = 'New',
      badgeColor,
      rating = 4.9,
      reviews = 0,
      price,
      originalPrice,
      stock = 20,
      featuredScore = 90,
      description = '',
      image = '/images/hero-obsidian.jpg',
      images = [],
      specs = [],
      colors = ['#17191f'],
      variations = {},
      archived = false,
    } = payload;

    const numPrice = Number(price);
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      throw new Error('Product price must be greater than 0');
    }

    const numOrig =
      originalPrice !== undefined && originalPrice !== '' && !Number.isNaN(Number(originalPrice))
        ? Number(originalPrice)
        : numPrice;
    if (!Number.isFinite(numOrig) || numOrig < numPrice) {
      throw new Error('Regular (original) price cannot be less than the selling price');
    }

    const numStock = Number(stock ?? 0);
    if (!Number.isFinite(numStock) || numStock < 0 || !Number.isInteger(Math.floor(numStock))) {
      throw new Error('Stock quantity cannot be negative');
    }
    const cleanStock = Math.floor(numStock);

    const cleanSku = sku && String(sku).trim() ? String(sku).trim().toUpperCase() : null;
    if (cleanSku && this.findBySku(cleanSku)) {
      const dupErr = new Error(`A product with SKU "${cleanSku}" already exists`);
      dupErr.status = 409;
      throw dupErr;
    }

    const resolvedBadgeColor = badgeColor || BADGE_COLORS[badge] || BADGE_COLORS.New;

    const parsedSpecs = Array.isArray(specs)
      ? specs.map((s) => String(s).trim()).filter(Boolean)
      : String(specs || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    const parsedColors = Array.isArray(colors)
      ? colors.map((c) => String(c).trim()).filter(Boolean)
      : String(colors || '#17191f')
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean);

    const primaryImg = String(image || '').trim() || '/images/hero-obsidian.jpg';
    const galleryImgs = Array.isArray(images)
      ? images.map((u) => String(u).trim()).filter(Boolean)
      : [];
    if (!galleryImgs.includes(primaryImg)) {
      galleryImgs.unshift(primaryImg);
    }

    const cleanVariations = normalizeVariations(variations);
    const isArchived = archived ? 1 : 0;

    db.exec('BEGIN');
    try {
      const res = db
        .prepare(`
          INSERT INTO products (
            sku, name, category, brand, badge, badge_color, rating, reviews,
            price, original_price, stock, in_stock, archived, featured_score,
            description, image, images_json, specs_json, colors_json, variations_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          cleanSku,
          String(name).trim(),
          String(category).trim(),
          String(brand).trim(),
          String(badge).trim(),
          resolvedBadgeColor,
          Number(rating) || 4.8,
          Math.max(0, Number(reviews) || 0),
          Math.round(numPrice * 100) / 100,
          Math.round(numOrig * 100) / 100,
          cleanStock,
          !isArchived && cleanStock > 0 ? 1 : 0,
          isArchived,
          Number(featuredScore) || 88,
          String(description || '').trim(),
          primaryImg,
          JSON.stringify(galleryImgs),
          JSON.stringify(parsedSpecs),
          JSON.stringify(parsedColors.length ? parsedColors : ['#17191f']),
          JSON.stringify(cleanVariations)
        );

      const newId = Number(res.lastInsertRowid);
      const finalSku = cleanSku || `AUX-SKU-${String(newId).padStart(4, '0')}`;
      if (!cleanSku) {
        db.prepare('UPDATE products SET sku = ? WHERE id = ?').run(finalSku, newId);
      }

      db.prepare(`
        INSERT INTO stock_movements (
          product_id, sku, previous_stock, change_qty, new_stock, reason, note, admin_id, admin_name
        ) VALUES (?, ?, 0, ?, ?, 'initial_stock', 'Initial catalog stock', ?, ?)
      `).run(
        newId,
        finalSku,
        cleanStock,
        cleanStock,
        adminUser?.id || null,
        adminUser?.name || 'Admin'
      );

      db.exec('COMMIT');
      return this.findById(newId, { includeArchived: true });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },

  update(id, payload, adminUser = null) {
    const current = this.findById(id, { includeArchived: true });
    if (!current) return null;

    const numPrice = payload.price !== undefined ? Number(payload.price) : current.price;
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      throw new Error('Product price must be greater than 0');
    }

    const numOrig =
      payload.originalPrice !== undefined && payload.originalPrice !== ''
        ? Number(payload.originalPrice)
        : Math.max(numPrice, current.originalPrice);
    if (!Number.isFinite(numOrig) || numOrig < numPrice) {
      throw new Error('Regular (original) price cannot be less than the selling price');
    }

    const rawStock = payload.stock !== undefined ? Number(payload.stock) : current.stock;
    if (!Number.isFinite(rawStock) || rawStock < 0) {
      throw new Error('Stock quantity cannot be negative');
    }
    const cleanStock = Math.floor(rawStock);

    const nextSku =
      payload.sku !== undefined && String(payload.sku).trim()
        ? String(payload.sku).trim().toUpperCase()
        : current.sku;

    if (nextSku && this.findBySku(nextSku, id)) {
      const dupErr = new Error(`A product with SKU "${nextSku}" already exists`);
      dupErr.status = 409;
      throw dupErr;
    }

    const nextBadge = payload.badge !== undefined ? String(payload.badge).trim() : current.badge;
    const resolvedBadgeColor =
      payload.badgeColor ||
      (nextBadge !== current.badge ? BADGE_COLORS[nextBadge] : current.badgeColor) ||
      BADGE_COLORS.New;

    const parsedSpecs =
      payload.specs !== undefined
        ? Array.isArray(payload.specs)
          ? payload.specs.map((s) => String(s).trim()).filter(Boolean)
          : String(payload.specs)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
        : current.specs;

    const parsedColors =
      payload.colors !== undefined
        ? Array.isArray(payload.colors)
          ? payload.colors.map((c) => String(c).trim()).filter(Boolean)
          : String(payload.colors)
              .split(',')
              .map((c) => c.trim())
              .filter(Boolean)
        : current.colors;

    const primaryImg =
      payload.image !== undefined
        ? String(payload.image).trim() || '/images/hero-obsidian.jpg'
        : current.image;

    const galleryImgs =
      payload.images !== undefined && Array.isArray(payload.images)
        ? payload.images.map((u) => String(u).trim()).filter(Boolean)
        : [...(current.images || [])];
    if (!galleryImgs.includes(primaryImg)) {
      galleryImgs.unshift(primaryImg);
    }

    const cleanVariations =
      payload.variations !== undefined
        ? normalizeVariations(payload.variations)
        : current.variations || {};

    const nextArchived =
      payload.archived !== undefined ? (payload.archived ? 1 : 0) : current.archived ? 1 : 0;

    const nextInStock =
      payload.inStock !== undefined
        ? !nextArchived && Boolean(payload.inStock) && cleanStock > 0
          ? 1
          : 0
        : !nextArchived && cleanStock > 0
          ? 1
          : 0;

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE products SET
          sku = ?, name = ?, category = ?, brand = ?, badge = ?, badge_color = ?,
          rating = ?, reviews = ?, price = ?, original_price = ?,
          stock = ?, in_stock = ?, archived = ?, featured_score = ?, description = ?,
          image = ?, images_json = ?, specs_json = ?, colors_json = ?, variations_json = ?,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(
        nextSku,
        payload.name !== undefined ? String(payload.name).trim() : current.name,
        payload.category !== undefined ? String(payload.category).trim() : current.category,
        payload.brand !== undefined ? String(payload.brand).trim() : current.brand,
        nextBadge,
        resolvedBadgeColor,
        payload.rating !== undefined ? Number(payload.rating) : current.rating,
        payload.reviews !== undefined ? Number(payload.reviews) : current.reviews,
        Math.round(numPrice * 100) / 100,
        Math.round(numOrig * 100) / 100,
        cleanStock,
        nextInStock,
        nextArchived,
        payload.featuredScore !== undefined ? Number(payload.featuredScore) : current.featuredScore,
        payload.description !== undefined ? String(payload.description).trim() : current.description,
        primaryImg,
        JSON.stringify(galleryImgs),
        JSON.stringify(parsedSpecs),
        JSON.stringify(parsedColors.length ? parsedColors : ['#17191f']),
        JSON.stringify(cleanVariations),
        Number(id)
      );

      if (cleanStock !== current.stock) {
        db.prepare(`
          INSERT INTO stock_movements (
            product_id, sku, previous_stock, change_qty, new_stock, reason, note, admin_id, admin_name
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          Number(id),
          nextSku,
          current.stock,
          cleanStock - current.stock,
          cleanStock,
          String(payload.stockReason || 'product_edit'),
          String(payload.stockNote || 'Updated via Product Editor'),
          adminUser?.id || null,
          adminUser?.name || 'Admin'
        );
      }

      db.exec('COMMIT');
      return this.findById(id, { includeArchived: true });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },

  delete(id, { forceHardDelete = false } = {}) {
    const existing = this.findById(id, { includeArchived: true });
    if (!existing) return null;

    const orderRefs = db
      .prepare('SELECT COUNT(*) AS cnt FROM order_items WHERE product_id = ?')
      .get(Number(id)).cnt;

    if (orderRefs > 0 && !forceHardDelete) {
      db.prepare(
        "UPDATE products SET archived = 1, in_stock = 0, updated_at = datetime('now') WHERE id = ?"
      ).run(Number(id));
      return {
        ...existing,
        archived: true,
        softArchived: true,
        orderRefs: Number(orderRefs),
      };
    }

    db.prepare('DELETE FROM products WHERE id = ?').run(Number(id));
    return {
      ...existing,
      softArchived: false,
      orderRefs: Number(orderRefs),
    };
  },

  // ==================== TRANSACTION-SAFE INVENTORY MANAGEMENT ====================
  adjustInventory({
    productId,
    mode = 'delta',
    quantity,
    reason,
    note = '',
    adminUser = null,
  }) {
    const cleanReason = String(reason || '').trim();
    if (!cleanReason) {
      throw new Error('A valid stock adjustment reason is required');
    }

    const parsedQty = Number(quantity);
    if (!Number.isFinite(parsedQty) || !Number.isInteger(parsedQty)) {
      throw new Error('Stock adjustment quantity must be an integer');
    }

    db.exec('BEGIN');
    try {
      const row = db
        .prepare('SELECT id, sku, name, stock, archived FROM products WHERE id = ?')
        .get(Number(productId));
      if (!row) {
        const notFound = new Error('Product not found');
        notFound.status = 404;
        throw notFound;
      }

      const prevStock = Number(row.stock || 0);
      const nextStock = mode === 'set' ? parsedQty : prevStock + parsedQty;

      if (nextStock < 0) {
        throw new Error(
          `Negative inventory is not permitted (current stock: ${prevStock}, attempted result: ${nextStock})`
        );
      }

      const delta = nextStock - prevStock;
      const inStock = !row.archived && nextStock > 0 ? 1 : 0;

      db.prepare(`
        UPDATE products
        SET stock = ?, in_stock = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(nextStock, inStock, Number(productId));

      const sku = row.sku || `AUX-SKU-${String(row.id).padStart(4, '0')}`;
      const movRes = db
        .prepare(`
          INSERT INTO stock_movements (
            product_id, sku, previous_stock, change_qty, new_stock, reason, note, admin_id, admin_name
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          Number(productId),
          sku,
          prevStock,
          delta,
          nextStock,
          cleanReason,
          String(note || '').trim(),
          adminUser?.id || null,
          adminUser?.name || 'Administrator'
        );

      db.exec('COMMIT');
      return {
        product: this.findById(productId, { includeArchived: true }),
        movementId: Number(movRes.lastInsertRowid),
      };
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },

  listStockMovements({ productId = null, limit = 80 } = {}) {
    const safeLimit = Math.min(250, Math.max(1, Number(limit) || 80));
    const rows = productId
      ? db
          .prepare(`
            SELECT sm.*, p.name AS product_name, p.image AS product_image, p.category AS product_category
            FROM stock_movements sm
            LEFT JOIN products p ON p.id = sm.product_id
            WHERE sm.product_id = ?
            ORDER BY sm.id DESC
            LIMIT ?
          `)
          .all(Number(productId), safeLimit)
      : db
          .prepare(`
            SELECT sm.*, p.name AS product_name, p.image AS product_image, p.category AS product_category
            FROM stock_movements sm
            LEFT JOIN products p ON p.id = sm.product_id
            ORDER BY sm.id DESC
            LIMIT ?
          `)
          .all(safeLimit);

    return rows.map((r) => ({
      id: r.id,
      productId: r.product_id,
      productName: r.product_name || `Product #${r.product_id}`,
      productImage: r.product_image || '/images/hero-obsidian.jpg',
      category: r.product_category || '',
      sku: r.sku,
      previousStock: Number(r.previous_stock),
      changeQty: Number(r.change_qty),
      newStock: Number(r.new_stock),
      reason: r.reason,
      note: r.note || '',
      adminId: r.admin_id,
      adminName: r.admin_name || 'System',
      createdAt: r.created_at,
    }));
  },
};
