import db from '../config/database.js';
import { formatProduct, ProductModel } from '../models/Product.js';
import { OrderModel } from '../models/Order.js';
import { UserModel } from '../models/User.js';
import { formatPromoRow, evaluatePromoRow } from '../utils/promoEvaluator.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PROMO_CODE_REGEX = /^[A-Z0-9_-]{2,24}$/;

const ALLOWED_SETTING_KEYS = new Set([
  'store_name',
  'support_email',
  'support_phone',
  'store_address',
  'currency_code',
  'currency_symbol',
  'free_shipping_threshold',
  'standard_shipping_fee',
  'express_shipping_fee',
  'tax_rate_percent',
  'low_stock_threshold',
  'order_processing_note',
  'store_status',
  'maintenance_mode',
]);

function readSettingsMap() {
  const rows = db.prepare('SELECT key, value FROM site_settings').all();
  const settings = {};
  for (const r of rows) settings[r.key] = r.value;
  return settings;
}

function resolveRangeStartIso(range = '30d') {
  const now = Date.now();
  if (range === '7d') return new Date(now - 7 * 86400000).toISOString().slice(0, 10);
  if (range === '30d') return new Date(now - 30 * 86400000).toISOString().slice(0, 10);
  if (range === '90d') return new Date(now - 90 * 86400000).toISOString().slice(0, 10);
  return null; // 'all'
}

function validatePromoInput(body = {}, isUpdate = false) {
  const cleanCode = String(body.code || '').trim().toUpperCase();
  if (!isUpdate || body.code !== undefined) {
    if (!PROMO_CODE_REGEX.test(cleanCode)) {
      return {
        error:
          'Coupon code must be 2–24 characters using letters, numbers, hyphens, or underscores',
      };
    }
  }

  const discountType = body.discountType === 'fixed' ? 'fixed' : 'percentage';
  const rawVal =
    body.discountValue !== undefined
      ? Number(body.discountValue)
      : Number(body.discountPercent);

  if (!Number.isFinite(rawVal) || rawVal <= 0) {
    return { error: 'Discount value must be greater than 0' };
  }
  if (discountType === 'percentage' && (rawVal < 1 || rawVal > 90)) {
    return { error: 'Percentage discount must be between 1% and 90%' };
  }

  const minOrder = Math.max(0, Number(body.minOrder) || 0);
  const maxDiscount =
    body.maxDiscount !== undefined && body.maxDiscount !== '' && body.maxDiscount !== null
      ? Number(body.maxDiscount)
      : null;
  if (maxDiscount !== null && (!Number.isFinite(maxDiscount) || maxDiscount <= 0)) {
    return { error: 'Maximum discount limit must be greater than 0 when specified' };
  }

  const usageLimit =
    body.usageLimit !== undefined && body.usageLimit !== '' && body.usageLimit !== null
      ? Math.floor(Number(body.usageLimit))
      : null;
  if (usageLimit !== null && (!Number.isFinite(usageLimit) || usageLimit < 1)) {
    return { error: 'Usage limit must be at least 1 when specified' };
  }

  const startsAt = body.startsAt && String(body.startsAt).trim() ? String(body.startsAt).trim() : null;
  const expiresAt =
    body.expiresAt && String(body.expiresAt).trim() ? String(body.expiresAt).trim() : null;

  if (startsAt && Number.isNaN(new Date(startsAt).getTime())) {
    return { error: 'Invalid start date format' };
  }
  if (expiresAt && Number.isNaN(new Date(expiresAt).getTime())) {
    return { error: 'Invalid expiry date format' };
  }
  if (startsAt && expiresAt) {
    const startMs = new Date(startsAt).getTime();
    const expStr = expiresAt.length === 10 ? `${expiresAt}T23:59:59.999Z` : expiresAt;
    if (new Date(expStr).getTime() < startMs) {
      return { error: 'Expiry date must be on or after the start date' };
    }
  }

  return {
    cleanCode,
    discountType,
    discountValue: Math.round(rawVal * 100) / 100,
    discountPercentInt:
      discountType === 'percentage' ? Math.round(rawVal) : 0,
    minOrder: Math.round(minOrder * 100) / 100,
    maxDiscount: maxDiscount !== null ? Math.round(maxDiscount * 100) / 100 : null,
    startsAt,
    expiresAt,
    usageLimit,
    description: String(body.description || '').trim(),
    active: body.active === undefined ? true : Boolean(body.active),
  };
}

export const adminController = {
  // ==================== 1. DASHBOARD OVERVIEW & REAL DB ANALYTICS ====================
  getDashboardStats(req, res) {
    const range = String(req.query?.range || '30d');
    const rangeStart = resolveRangeStartIso(range);
    const settings = readSettingsMap();
    const lowStockThreshold = Math.max(1, Number(settings.low_stock_threshold) || 10);

    const revenueRow = db
      .prepare("SELECT COALESCE(SUM(total), 0) AS revenue FROM orders WHERE status != 'cancelled'")
      .get();

    const paidRevenueRow = db
      .prepare(
        "SELECT COALESCE(SUM(total), 0) AS revenue FROM orders WHERE status != 'cancelled' AND payment_status = 'paid'"
      )
      .get();

    const rangeRevenueRow = rangeStart
      ? db
          .prepare(
            "SELECT COALESCE(SUM(total), 0) AS revenue FROM orders WHERE status != 'cancelled' AND date(created_at) >= date(?)"
          )
          .get(rangeStart)
      : revenueRow;

    const totalOrders = db.prepare('SELECT COUNT(*) AS cnt FROM orders').get().cnt;
    const pendingVerification = db
      .prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'pending_verification'")
      .get().cnt;
    const verifiedOrders = db
      .prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'verified'")
      .get().cnt;
    const inTransitOrders = db
      .prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status IN ('shipped', 'out_for_delivery')")
      .get().cnt;
    const pendingOrders = db
      .prepare(
        "SELECT COUNT(*) AS cnt FROM orders WHERE status IN ('pending_verification', 'verified', 'shipped', 'out_for_delivery')"
      )
      .get().cnt;
    const deliveredOrders = db
      .prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'delivered'")
      .get().cnt;
    const cancelledOrders = db
      .prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'cancelled'")
      .get().cnt;

    const totalProducts = db
      .prepare('SELECT COUNT(*) AS cnt FROM products WHERE COALESCE(archived, 0) = 0')
      .get().cnt;
    const archivedProducts = db
      .prepare('SELECT COUNT(*) AS cnt FROM products WHERE COALESCE(archived, 0) = 1')
      .get().cnt;
    const totalCategories = db
      .prepare('SELECT COUNT(*) AS cnt FROM categories WHERE COALESCE(active, 1) = 1')
      .get().cnt;

    const outOfStockRows = db
      .prepare(
        'SELECT * FROM products WHERE COALESCE(archived, 0) = 0 AND (stock <= 0 OR in_stock = 0) ORDER BY id ASC'
      )
      .all()
      .map(formatProduct);

    const lowStockOnlyRows = db
      .prepare(
        'SELECT * FROM products WHERE COALESCE(archived, 0) = 0 AND stock > 0 AND stock <= ? ORDER BY stock ASC'
      )
      .all(lowStockThreshold)
      .map(formatProduct);

    const alertProducts = db
      .prepare(
        'SELECT * FROM products WHERE COALESCE(archived, 0) = 0 AND stock <= ? ORDER BY stock ASC'
      )
      .all(lowStockThreshold)
      .map(formatProduct);

    const totalCustomers = db
      .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'customer'")
      .get().cnt;
    const openTickets = db
      .prepare("SELECT COUNT(*) AS cnt FROM support_tickets WHERE status != 'resolved'")
      .get().cnt;

    // Revenue & Order Trends time-series from real orders table
    const trendRows = rangeStart
      ? db
          .prepare(`
            SELECT
              date(created_at) AS day,
              COUNT(*) AS totalOrders,
              SUM(CASE WHEN status != 'cancelled' THEN 1 ELSE 0 END) AS validOrders,
              SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS completedOrders,
              ROUND(COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total ELSE 0 END), 0), 2) AS revenue
            FROM orders
            WHERE date(created_at) >= date(?)
            GROUP BY date(created_at)
            ORDER BY day ASC
          `)
          .all(rangeStart)
      : db
          .prepare(`
            SELECT
              date(created_at) AS day,
              COUNT(*) AS totalOrders,
              SUM(CASE WHEN status != 'cancelled' THEN 1 ELSE 0 END) AS validOrders,
              SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS completedOrders,
              ROUND(COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total ELSE 0 END), 0), 2) AS revenue
            FROM orders
            GROUP BY date(created_at)
            ORDER BY day ASC
          `)
          .all();

    // Best-selling products from real order_items
    const bestSellers = db
      .prepare(`
        SELECT
          oi.product_id AS productId,
          oi.product_name AS name,
          oi.product_image AS image,
          COALESCE(p.category, 'Catalog') AS category,
          COALESCE(p.sku, '') AS sku,
          SUM(oi.quantity) AS unitsSold,
          ROUND(SUM(oi.unit_price * oi.quantity), 2) AS revenue
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        LEFT JOIN products p ON p.id = oi.product_id
        WHERE o.status != 'cancelled'
        GROUP BY oi.product_id, oi.product_name, oi.product_image
        ORDER BY unitsSold DESC, revenue DESC
        LIMIT 6
      `)
      .all()
      .map((r) => ({
        ...r,
        unitsSold: Number(r.unitsSold || 0),
        revenue: Number(r.revenue || 0),
      }));

    // Top product categories combining catalog counts and actual sales revenue
    const topCategories = db
      .prepare(`
        SELECT
          c.name AS category,
          (SELECT COUNT(*) FROM products p WHERE LOWER(p.category) = LOWER(c.name) AND COALESCE(p.archived, 0) = 0) AS productCount,
          (SELECT COALESCE(SUM(p.stock), 0) FROM products p WHERE LOWER(p.category) = LOWER(c.name) AND COALESCE(p.archived, 0) = 0) AS totalStock,
          COALESCE((
            SELECT SUM(oi.quantity)
            FROM order_items oi
            JOIN orders o ON o.id = oi.order_id
            JOIN products p2 ON p2.id = oi.product_id
            WHERE o.status != 'cancelled' AND LOWER(p2.category) = LOWER(c.name)
          ), 0) AS unitsSold,
          ROUND(COALESCE((
            SELECT SUM(oi.unit_price * oi.quantity)
            FROM order_items oi
            JOIN orders o ON o.id = oi.order_id
            JOIN products p2 ON p2.id = oi.product_id
            WHERE o.status != 'cancelled' AND LOWER(p2.category) = LOWER(c.name)
          ), 0), 2) AS revenue
        FROM categories c
        WHERE COALESCE(c.active, 1) = 1
        ORDER BY revenue DESC, productCount DESC
      `)
      .all()
      .map((r) => ({
        category: r.category,
        productCount: Number(r.productCount || 0),
        totalStock: Number(r.totalStock || 0),
        unitsSold: Number(r.unitsSold || 0),
        revenue: Number(r.revenue || 0),
      }));

    // Recent orders (latest 6)
    const recentOrders = OrderModel.findAll('all').slice(0, 6);

    // Recent customer registrations (latest 6 customers, strictly safe fields)
    const recentCustomers = UserModel.listAllWithStats({ role: 'customer' }).slice(0, 6);

    return res.json({
      range,
      lowStockThreshold,
      revenue: Math.round(Number(revenueRow.revenue) * 100) / 100,
      paidRevenue: Math.round(Number(paidRevenueRow.revenue) * 100) / 100,
      rangeRevenue: Math.round(Number(rangeRevenueRow.revenue) * 100) / 100,
      orders: {
        total: Number(totalOrders),
        pending: Number(pendingOrders),
        pendingVerification: Number(pendingVerification),
        verified: Number(verifiedOrders),
        inTransit: Number(inTransitOrders),
        completed: Number(deliveredOrders),
        delivered: Number(deliveredOrders),
        cancelled: Number(cancelledOrders),
      },
      products: {
        total: Number(totalProducts),
        archived: Number(archivedProducts),
        categories: Number(totalCategories),
        lowStockCount: lowStockOnlyRows.length,
        outOfStockCount: outOfStockRows.length,
        lowStockItems: alertProducts,
        categoryBreakdown: topCategories,
      },
      customers: {
        total: Number(totalCustomers),
        recent: recentCustomers,
      },
      support: {
        openTickets: Number(openTickets),
      },
      trends: trendRows.map((t) => ({
        day: t.day,
        totalOrders: Number(t.totalOrders || 0),
        validOrders: Number(t.validOrders || 0),
        completedOrders: Number(t.completedOrders || 0),
        revenue: Number(t.revenue || 0),
      })),
      bestSellers,
      topCategories,
      recentOrders,
    });
  },

  getReports(_req, res) {
    const salesByCategory = db
      .prepare(`
        SELECT
          COALESCE(p.category, 'Uncategorized') AS category,
          SUM(oi.quantity) AS unitsSold,
          ROUND(SUM(oi.unit_price * oi.quantity), 2) AS revenue
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        LEFT JOIN products p ON p.id = oi.product_id
        WHERE o.status != 'cancelled'
        GROUP BY COALESCE(p.category, 'Uncategorized')
        ORDER BY revenue DESC
      `)
      .all();

    const topProducts = db
      .prepare(`
        SELECT
          oi.product_name AS name,
          oi.product_image AS image,
          SUM(oi.quantity) AS unitsSold,
          ROUND(SUM(oi.unit_price * oi.quantity), 2) AS revenue
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        WHERE o.status != 'cancelled'
        GROUP BY oi.product_name, oi.product_image
        ORDER BY revenue DESC
        LIMIT 6
      `)
      .all();

    const paymentBreakdown = db
      .prepare(`
        SELECT
          method,
          status,
          COUNT(*) AS count,
          ROUND(SUM(amount), 2) AS totalAmount
        FROM payments
        GROUP BY method, status
        ORDER BY totalAmount DESC
      `)
      .all();

    const inventoryValuation = db
      .prepare(`
        SELECT
          COUNT(*) AS totalSkus,
          COALESCE(SUM(stock), 0) AS totalUnits,
          ROUND(COALESCE(SUM(price * stock), 0), 2) AS retailValue
        FROM products
        WHERE COALESCE(archived, 0) = 0
      `)
      .get();

    const newsletterCount = db
      .prepare('SELECT COUNT(*) AS cnt FROM newsletter_subscribers')
      .get().cnt;

    return res.json({
      salesByCategory,
      topProducts,
      paymentBreakdown,
      inventoryValuation,
      newsletterSubscribers: Number(newsletterCount),
    });
  },

  // ==================== 2. CUSTOMER ACCOUNTS MANAGEMENT ====================
  getUsers(req, res) {
    const { search, status, role } = req.query || {};
    return res.json(UserModel.listAllWithStats({ search, status, role }));
  },

  getUserDetail(req, res) {
    const targetId = Number(req.params.id);
    const user = UserModel.findById(targetId);
    if (!user) return res.status(404).json({ error: 'Customer not found' });

    const addresses = UserModel.listAddresses(targetId);
    const orders = OrderModel.findByUser(user.id, user.email);
    const totalSpent =
      Math.round(
        orders
          .filter((o) => o.status !== 'cancelled')
          .reduce((s, o) => s + Number(o.total || 0), 0) * 100
      ) / 100;

    return res.json({
      user,
      addresses,
      orders,
      stats: {
        orderCount: orders.length,
        totalSpent,
      },
    });
  },

  updateUser(req, res) {
    const targetId = Number(req.params.id);
    // Strictly prevent administrators from modifying their own status or role privileges
    if (targetId === Number(req.user.id)) {
      if (req.body?.active !== undefined || req.body?.role !== undefined) {
        return res.status(400).json({
          error:
            'Cannot modify your own administrator account status or access privileges',
        });
      }
    }

    if (req.body?.role !== undefined && !['customer', 'admin'].includes(req.body.role)) {
      return res.status(400).json({ error: 'Invalid user role' });
    }

    const updated = UserModel.updateByAdmin(targetId, {
      active: req.body?.active,
      role: req.body?.role,
    });
    if (!updated) return res.status(404).json({ error: 'User not found' });
    return res.json(updated);
  },

  deleteUser(req, res) {
    const targetId = Number(req.params.id);
    if (targetId === Number(req.user.id)) {
      return res.status(400).json({ error: 'Cannot delete your own active admin account' });
    }

    const target = UserModel.findById(targetId);
    if (!target) return res.status(404).json({ error: 'User not found' });

    const orderCount = UserModel.countOrdersForUser(targetId);
    if (orderCount > 0) {
      return res.status(409).json({
        error: `Cannot delete "${target.email}" because ${orderCount} order(s) are linked to this customer. Deactivate the account instead to preserve order history.`,
        orderCount,
      });
    }

    UserModel.deleteById(targetId);
    return res.json({ deleted: true, id: targetId });
  },

  // ==================== 3. INVENTORY & STOCK MOVEMENTS ====================
  getInventory(req, res) {
    const settings = readSettingsMap();
    const lowStockThreshold = Math.max(1, Number(settings.low_stock_threshold) || 10);
    const { productId, limit } = req.query || {};

    const products = ProductModel.findAll({ includeArchived: true });
    const activeProducts = products.filter((p) => !p.archived);
    const lowStockCount = activeProducts.filter(
      (p) => p.stock > 0 && p.stock <= lowStockThreshold
    ).length;
    const outOfStockCount = activeProducts.filter((p) => p.stock <= 0).length;
    const totalUnits = activeProducts.reduce((sum, p) => sum + Number(p.stock || 0), 0);

    const movements = ProductModel.listStockMovements({
      productId: productId || null,
      limit: limit || 80,
    });

    return res.json({
      lowStockThreshold,
      summary: {
        totalSkus: activeProducts.length,
        archivedSkus: products.length - activeProducts.length,
        totalUnits,
        lowStockCount,
        outOfStockCount,
      },
      products,
      movements,
    });
  },

  adjustInventory(req, res) {
    const { productId, mode = 'delta', quantity, reason, note = '' } = req.body || {};
    if (!productId) {
      return res.status(400).json({ error: 'productId is required' });
    }
    try {
      const result = ProductModel.adjustInventory({
        productId,
        mode: mode === 'set' ? 'set' : 'delta',
        quantity,
        reason,
        note,
        adminUser: req.user,
      });
      return res.json({
        ...result,
        movements: ProductModel.listStockMovements({ limit: 80 }),
      });
    } catch (err) {
      return res
        .status(err.status || 400)
        .json({ error: err.message || 'Stock adjustment failed' });
    }
  },

  // ==================== 4. IMAGE UPLOAD ====================
  uploadImage(req, res) {
    if (!req.file) {
      return res.status(400).json({ error: 'No image file uploaded' });
    }
    return res.status(201).json({
      imageUrl: `/uploads/${req.file.filename}`,
    });
  },

  // ==================== 5. STORE SETTINGS ====================
  getSettings(_req, res) {
    return res.json(readSettingsMap());
  },

  updateSettings(req, res) {
    const body = req.body || {};
    const numericRules = [
      { key: 'free_shipping_threshold', min: 0, max: 100000, label: 'Free delivery threshold' },
      { key: 'standard_shipping_fee', min: 0, max: 5000, label: 'Standard delivery charge' },
      { key: 'express_shipping_fee', min: 0, max: 5000, label: 'Express delivery charge' },
      { key: 'tax_rate_percent', min: 0, max: 50, label: 'Tax rate percentage' },
      { key: 'low_stock_threshold', min: 1, max: 500, label: 'Low-stock alert threshold' },
    ];

    for (const rule of numericRules) {
      if (body[rule.key] !== undefined) {
        const val = Number(body[rule.key]);
        if (!Number.isFinite(val) || val < rule.min || val > rule.max) {
          return res.status(400).json({
            error: `${rule.label} must be a valid number between ${rule.min} and ${rule.max}`,
          });
        }
      }
    }

    if (body.store_name !== undefined && String(body.store_name).trim().length < 2) {
      return res.status(400).json({ error: 'Store name must be at least 2 characters' });
    }
    if (
      body.support_email !== undefined &&
      String(body.support_email).trim() !== '' &&
      !EMAIL_REGEX.test(String(body.support_email).trim())
    ) {
      return res.status(400).json({ error: 'Support email must be a valid email address' });
    }

    const upsert = db.prepare(
      'INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    );

    db.exec('BEGIN');
    try {
      for (const [k, v] of Object.entries(body)) {
        if (!ALLOWED_SETTING_KEYS.has(k)) continue;
        upsert.run(String(k), String(v ?? '').trim());
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      return res.status(500).json({ error: err.message || 'Failed to update settings' });
    }

    return res.json(readSettingsMap());
  },

  // ==================== 6. COUPONS & PROMOTIONS ====================
  getPublicPromos(_req, res) {
    const rows = db
      .prepare('SELECT * FROM promo_codes WHERE active = 1 ORDER BY id ASC')
      .all();
    const now = new Date();
    const eligible = rows
      .map(formatPromoRow)
      .filter((p) => {
        if (p.startsAt && new Date(p.startsAt).getTime() > now.getTime()) return false;
        if (p.expiresAt) {
          const expStr = p.expiresAt.length === 10 ? `${p.expiresAt}T23:59:59.999Z` : p.expiresAt;
          if (new Date(expStr).getTime() < now.getTime()) return false;
        }
        if (p.usageLimit !== null && p.usageCount >= p.usageLimit) return false;
        return true;
      });
    return res.json(eligible);
  },

  validatePromo(req, res) {
    const { code, subtotal = 0 } = req.body || {};
    if (!code) return res.status(400).json({ error: 'Promo code is required' });

    const promo = db
      .prepare('SELECT * FROM promo_codes WHERE UPPER(code) = ?')
      .get(String(code).trim().toUpperCase());

    if (!promo || !promo.active) {
      return res.status(404).json({ error: 'Invalid or inactive promo code' });
    }

    const result = evaluatePromoRow(promo, subtotal);
    if (!result.valid) {
      return res.status(result.status || 400).json({ error: result.error });
    }

    return res.json(result.clientPayload);
  },

  getAllPromos(_req, res) {
    const rows = db.prepare('SELECT * FROM promo_codes ORDER BY id DESC').all();
    return res.json(rows.map(formatPromoRow));
  },

  createPromo(req, res) {
    const parsed = validatePromoInput(req.body || {}, false);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }

    try {
      const result = db
        .prepare(`
          INSERT INTO promo_codes (
            code, discount_type, discount_value, discount_percent, min_order,
            max_discount, starts_at, expires_at, usage_limit, description, active
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          parsed.cleanCode,
          parsed.discountType,
          parsed.discountValue,
          parsed.discountPercentInt,
          parsed.minOrder,
          parsed.maxDiscount,
          parsed.startsAt,
          parsed.expiresAt,
          parsed.usageLimit,
          parsed.description,
          parsed.active ? 1 : 0
        );

      const created = db
        .prepare('SELECT * FROM promo_codes WHERE id = ?')
        .get(Number(result.lastInsertRowid));
      return res.status(201).json(formatPromoRow(created));
    } catch {
      return res
        .status(409)
        .json({ error: `Coupon code "${parsed.cleanCode}" already exists` });
    }
  },

  updatePromo(req, res) {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Coupon not found' });

    const mergedBody = {
      code: req.body?.code !== undefined ? req.body.code : existing.code,
      discountType:
        req.body?.discountType !== undefined ? req.body.discountType : existing.discount_type,
      discountValue:
        req.body?.discountValue !== undefined
          ? req.body.discountValue
          : req.body?.discountPercent !== undefined
            ? req.body.discountPercent
            : existing.discount_value ?? existing.discount_percent,
      minOrder: req.body?.minOrder !== undefined ? req.body.minOrder : existing.min_order,
      maxDiscount:
        req.body?.maxDiscount !== undefined ? req.body.maxDiscount : existing.max_discount,
      startsAt: req.body?.startsAt !== undefined ? req.body.startsAt : existing.starts_at,
      expiresAt: req.body?.expiresAt !== undefined ? req.body.expiresAt : existing.expires_at,
      usageLimit: req.body?.usageLimit !== undefined ? req.body.usageLimit : existing.usage_limit,
      description:
        req.body?.description !== undefined ? req.body.description : existing.description,
      active: req.body?.active !== undefined ? req.body.active : Boolean(existing.active),
    };

    const parsed = validatePromoInput(mergedBody, true);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }

    try {
      db.prepare(`
        UPDATE promo_codes SET
          code = ?, discount_type = ?, discount_value = ?, discount_percent = ?,
          min_order = ?, max_discount = ?, starts_at = ?, expires_at = ?,
          usage_limit = ?, description = ?, active = ?
        WHERE id = ?
      `).run(
        parsed.cleanCode,
        parsed.discountType,
        parsed.discountValue,
        parsed.discountPercentInt,
        parsed.minOrder,
        parsed.maxDiscount,
        parsed.startsAt,
        parsed.expiresAt,
        parsed.usageLimit,
        parsed.description,
        parsed.active ? 1 : 0,
        id
      );

      const updated = db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(id);
      return res.json(formatPromoRow(updated));
    } catch {
      return res
        .status(409)
        .json({ error: `Coupon code "${parsed.cleanCode}" conflicts with an existing coupon` });
    }
  },

  togglePromo(req, res) {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Promo code not found' });

    const nextActive =
      req.body?.active !== undefined ? (req.body.active ? 1 : 0) : existing.active ? 0 : 1;
    db.prepare('UPDATE promo_codes SET active = ? WHERE id = ?').run(nextActive, id);

    const updated = db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(id);
    return res.json(formatPromoRow(updated));
  },

  deletePromo(req, res) {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM promo_codes WHERE id = ?').run(id);
    return res.json({ deleted: true, id });
  },

  // ==================== 7. SUPPORT TICKETS & NEWSLETTER ====================
  submitSupportTicket(req, res) {
    const { name, email, message } = req.body || {};
    if (!name || !email || !message) {
      return res.status(400).json({ error: 'Name, email, and message are required' });
    }
    const ticketNumber = `TKT-${Math.floor(1000 + Math.random() * 9000)}`;
    const result = db
      .prepare(
        'INSERT INTO support_tickets (ticket_number, name, email, message, status) VALUES (?, ?, ?, ?, ?)'
      )
      .run(
        ticketNumber,
        String(name).trim(),
        String(email).trim().toLowerCase(),
        String(message).trim(),
        'open'
      );

    return res.status(201).json({
      id: Number(result.lastInsertRowid),
      ticketId: ticketNumber,
      status: 'received',
    });
  },

  getTickets(_req, res) {
    const rows = db.prepare('SELECT * FROM support_tickets ORDER BY id DESC').all();
    return res.json(
      rows.map((r) => ({
        id: r.id,
        ticketNumber: r.ticket_number,
        name: r.name,
        email: r.email,
        message: r.message,
        status: r.status,
        adminReply: r.admin_reply,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }))
    );
  },

  replyTicket(req, res) {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Ticket not found' });

    const status = req.body?.status || existing.status;
    const adminReply =
      req.body?.adminReply !== undefined
        ? String(req.body.adminReply).trim()
        : existing.admin_reply;

    db.prepare(`
      UPDATE support_tickets
      SET status = ?, admin_reply = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(status, adminReply, id);

    const updated = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(id);
    return res.json({
      id: updated.id,
      ticketNumber: updated.ticket_number,
      name: updated.name,
      email: updated.email,
      message: updated.message,
      status: updated.status,
      adminReply: updated.admin_reply,
      createdAt: updated.created_at,
      updatedAt: updated.updated_at,
    });
  },

  subscribeNewsletter(req, res) {
    const { email } = req.body || {};
    if (!email || !String(email).includes('@')) {
      return res.status(400).json({ error: 'Valid email address is required' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    db.prepare('INSERT OR IGNORE INTO newsletter_subscribers (email) VALUES (?)').run(cleanEmail);
    return res.status(201).json({ subscribed: true, email: cleanEmail });
  },
};
