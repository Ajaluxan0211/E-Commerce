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

async function readSettingsMap() {
  const rows = await db.all('SELECT key, value FROM site_settings');
  const settings = {};
  for (const r of rows) settings[r.key] = r.value;
  return settings;
}

function resolveRangeStartIso(range = '30d') {
  const now = Date.now();
  if (range === '7d') return new Date(now - 7 * 86400000).toISOString().slice(0, 10);
  if (range === '30d') return new Date(now - 30 * 86400000).toISOString().slice(0, 10);
  if (range === '90d') return new Date(now - 90 * 86400000).toISOString().slice(0, 10);
  return null;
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
    discountPercentInt: discountType === 'percentage' ? Math.round(rawVal) : 0,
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
  async getDashboardStats(req, res) {
    const range = String(req.query?.range || '30d');
    const rangeStart = resolveRangeStartIso(range);
    const settings = await readSettingsMap();
    const lowStockThreshold = Math.max(1, Number(settings.low_stock_threshold) || 10);

    const revenueRow = await db.get(
      "SELECT COALESCE(SUM(total), 0) AS revenue FROM orders WHERE status != 'cancelled'"
    );
    const paidRevenueRow = await db.get(
      "SELECT COALESCE(SUM(total), 0) AS revenue FROM orders WHERE status != 'cancelled' AND payment_status = 'paid'"
    );
    const rangeRevenueRow = rangeStart
      ? await db.get(
          "SELECT COALESCE(SUM(total), 0) AS revenue FROM orders WHERE status != 'cancelled' AND date(created_at) >= date(?)",
          rangeStart
        )
      : revenueRow;

    const totalOrders = (await db.get('SELECT COUNT(*) AS cnt FROM orders')).cnt;
    const pendingVerification = (
      await db.get("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'pending_verification'")
    ).cnt;
    const verifiedOrders = (
      await db.get("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'verified'")
    ).cnt;
    const inTransitOrders = (
      await db.get(
        "SELECT COUNT(*) AS cnt FROM orders WHERE status IN ('shipped', 'out_for_delivery')"
      )
    ).cnt;
    const pendingOrders = (
      await db.get(
        "SELECT COUNT(*) AS cnt FROM orders WHERE status IN ('pending_verification', 'verified', 'shipped', 'out_for_delivery')"
      )
    ).cnt;
    const deliveredOrders = (
      await db.get("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'delivered'")
    ).cnt;
    const cancelledOrders = (
      await db.get("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'cancelled'")
    ).cnt;

    const totalProducts = (
      await db.get('SELECT COUNT(*) AS cnt FROM products WHERE COALESCE(archived, 0) = 0')
    ).cnt;
    const archivedProducts = (
      await db.get('SELECT COUNT(*) AS cnt FROM products WHERE COALESCE(archived, 0) = 1')
    ).cnt;
    const totalCategories = (
      await db.get('SELECT COUNT(*) AS cnt FROM categories WHERE COALESCE(active, 1) = 1')
    ).cnt;

    const outOfStockRows = (
      await db.all(
        'SELECT * FROM products WHERE COALESCE(archived, 0) = 0 AND (stock <= 0 OR in_stock = 0) ORDER BY id ASC'
      )
    ).map(formatProduct);

    const lowStockOnlyRows = (
      await db.all(
        'SELECT * FROM products WHERE COALESCE(archived, 0) = 0 AND stock > 0 AND stock <= ? ORDER BY stock ASC',
        lowStockThreshold
      )
    ).map(formatProduct);

    const alertProducts = (
      await db.all(
        'SELECT * FROM products WHERE COALESCE(archived, 0) = 0 AND stock <= ? ORDER BY stock ASC',
        lowStockThreshold
      )
    ).map(formatProduct);

    const totalCustomers = (
      await db.get("SELECT COUNT(*) AS cnt FROM users WHERE role = 'customer'")
    ).cnt;
    const openTickets = (
      await db.get("SELECT COUNT(*) AS cnt FROM support_tickets WHERE status != 'resolved'")
    ).cnt;
    const totalReviews = (await db.get('SELECT COUNT(*) AS cnt FROM product_reviews')).cnt;

    const trendRows = rangeStart
      ? await db.all(
          `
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
          `,
          rangeStart
        )
      : await db.all(`
          SELECT
            date(created_at) AS day,
            COUNT(*) AS totalOrders,
            SUM(CASE WHEN status != 'cancelled' THEN 1 ELSE 0 END) AS validOrders,
            SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS completedOrders,
            ROUND(COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total ELSE 0 END), 0), 2) AS revenue
          FROM orders
          GROUP BY date(created_at)
          ORDER BY day ASC
        `);

    const bestSellers = (
      await db.all(`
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
    ).map((r) => ({
      ...r,
      unitsSold: Number(r.unitsSold || 0),
      revenue: Number(r.revenue || 0),
    }));

    const topCategories = (
      await db.all(`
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
    ).map((r) => ({
      category: r.category,
      productCount: Number(r.productCount || 0),
      totalStock: Number(r.totalStock || 0),
      unitsSold: Number(r.unitsSold || 0),
      revenue: Number(r.revenue || 0),
    }));

    const recentOrders = (await OrderModel.findAll('all')).slice(0, 6);
    const recentCustomers = (await UserModel.listAllWithStats({ role: 'customer' })).slice(0, 6);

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
        totalReviews: Number(totalReviews),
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

  async getReports(_req, res) {
    const salesByCategory = await db.all(`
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
    `);

    const topProducts = await db.all(`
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
    `);

    const paymentBreakdown = await db.all(`
      SELECT
        method,
        status,
        COUNT(*) AS count,
        ROUND(SUM(amount), 2) AS totalAmount
      FROM payments
      GROUP BY method, status
      ORDER BY totalAmount DESC
    `);

    const inventoryValuation = await db.get(`
      SELECT
        COUNT(*) AS totalSkus,
        COALESCE(SUM(stock), 0) AS totalUnits,
        ROUND(COALESCE(SUM(price * stock), 0), 2) AS retailValue
      FROM products
      WHERE COALESCE(archived, 0) = 0
    `);

    const newsletterCount = (
      await db.get('SELECT COUNT(*) AS cnt FROM newsletter_subscribers')
    ).cnt;

    return res.json({
      salesByCategory,
      topProducts,
      paymentBreakdown,
      inventoryValuation,
      newsletterSubscribers: Number(newsletterCount),
    });
  },

  // ==================== 2. CUSTOMER ACCOUNTS MANAGEMENT ====================
  async getUsers(req, res) {
    const { search, status, role } = req.query || {};
    return res.json(await UserModel.listAllWithStats({ search, status, role }));
  },

  async getUserDetail(req, res) {
    const targetId = Number(req.params.id);
    const user = await UserModel.findById(targetId);
    if (!user) return res.status(404).json({ error: 'Customer not found' });

    const addresses = await UserModel.listAddresses(targetId);
    const orders = await OrderModel.findByUser(user.id, user.email);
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

  async updateUser(req, res) {
    const targetId = Number(req.params.id);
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

    const updated = await UserModel.updateByAdmin(targetId, {
      active: req.body?.active,
      role: req.body?.role,
    });
    if (!updated) return res.status(404).json({ error: 'User not found' });
    return res.json(updated);
  },

  async deleteUser(req, res) {
    const targetId = Number(req.params.id);
    if (targetId === Number(req.user.id)) {
      return res.status(400).json({ error: 'Cannot delete your own active admin account' });
    }

    const target = await UserModel.findById(targetId);
    if (!target) return res.status(404).json({ error: 'User not found' });

    const orderCount = await UserModel.countOrdersForUser(targetId);
    if (orderCount > 0) {
      return res.status(409).json({
        error: `Cannot delete "${target.email}" because ${orderCount} order(s) are linked to this customer. Deactivate the account instead to preserve order history.`,
        orderCount,
      });
    }

    await UserModel.deleteById(targetId);
    return res.json({ deleted: true, id: targetId });
  },

  // ==================== 3. INVENTORY & STOCK MOVEMENTS ====================
  async getInventory(req, res) {
    const settings = await readSettingsMap();
    const lowStockThreshold = Math.max(1, Number(settings.low_stock_threshold) || 10);
    const { productId, limit } = req.query || {};

    const products = await ProductModel.findAll({ includeArchived: true });
    const activeProducts = products.filter((p) => !p.archived);
    const lowStockCount = activeProducts.filter(
      (p) => p.stock > 0 && p.stock <= lowStockThreshold
    ).length;
    const outOfStockCount = activeProducts.filter((p) => p.stock <= 0).length;
    const totalUnits = activeProducts.reduce((sum, p) => sum + Number(p.stock || 0), 0);

    const movements = await ProductModel.listStockMovements({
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

  async adjustInventory(req, res) {
    const { productId, mode = 'delta', quantity, reason, note = '' } = req.body || {};
    if (!productId) {
      return res.status(400).json({ error: 'productId is required' });
    }
    try {
      const result = await ProductModel.adjustInventory({
        productId,
        mode: mode === 'set' ? 'set' : 'delta',
        quantity,
        reason,
        note,
        adminUser: req.user,
      });
      return res.json({
        ...result,
        movements: await ProductModel.listStockMovements({ limit: 80 }),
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
      imageUrl: req.uploadedImageUrl || `/uploads/${req.file.filename}`,
    });
  },

  // ==================== 5. STORE SETTINGS ====================
  async getSettings(_req, res) {
    return res.json(await readSettingsMap());
  },

  async updateSettings(req, res) {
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

    try {
      await db.transaction(async (tx) => {
        for (const [k, v] of Object.entries(body)) {
          if (!ALLOWED_SETTING_KEYS.has(k)) continue;
          await tx.run(
            'INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
            String(k),
            String(v ?? '').trim()
          );
        }
      });
    } catch (err) {
      return res.status(500).json({ error: err.message || 'Failed to update settings' });
    }

    return res.json(await readSettingsMap());
  },

  // ==================== 6. COUPONS & PROMOTIONS ====================
  async getPublicPromos(_req, res) {
    const rows = await db.all('SELECT * FROM promo_codes WHERE active = 1 ORDER BY id ASC');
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

  async validatePromo(req, res) {
    const { code, subtotal = 0 } = req.body || {};
    if (!code) return res.status(400).json({ error: 'Promo code is required' });

    const promo = await db.get(
      'SELECT * FROM promo_codes WHERE UPPER(code) = ?',
      String(code).trim().toUpperCase()
    );

    if (!promo || !promo.active) {
      return res.status(404).json({ error: 'Invalid or inactive promo code' });
    }

    const settings = await readSettingsMap();
    const result = evaluatePromoRow(promo, subtotal, new Date(), settings.currency_symbol || '$');
    if (!result.valid) {
      return res.status(result.status || 400).json({ error: result.error });
    }

    return res.json(result.clientPayload);
  },

  async getAllPromos(_req, res) {
    const rows = await db.all('SELECT * FROM promo_codes ORDER BY id DESC');
    return res.json(rows.map(formatPromoRow));
  },

  async createPromo(req, res) {
    const parsed = validatePromoInput(req.body || {}, false);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }

    try {
      const result = await db.run(
        `
          INSERT INTO promo_codes (
            code, discount_type, discount_value, discount_percent, min_order,
            max_discount, starts_at, expires_at, usage_limit, description, active
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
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

      const created = await db.get(
        'SELECT * FROM promo_codes WHERE id = ?',
        Number(result.lastInsertRowid)
      );
      return res.status(201).json(formatPromoRow(created));
    } catch {
      return res
        .status(409)
        .json({ error: `Coupon code "${parsed.cleanCode}" already exists` });
    }
  },

  async updatePromo(req, res) {
    const id = Number(req.params.id);
    const existing = await db.get('SELECT * FROM promo_codes WHERE id = ?', id);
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
      await db.run(
        `
          UPDATE promo_codes SET
            code = ?, discount_type = ?, discount_value = ?, discount_percent = ?,
            min_order = ?, max_discount = ?, starts_at = ?, expires_at = ?,
            usage_limit = ?, description = ?, active = ?
          WHERE id = ?
        `,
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

      const updated = await db.get('SELECT * FROM promo_codes WHERE id = ?', id);
      return res.json(formatPromoRow(updated));
    } catch {
      return res
        .status(409)
        .json({ error: `Coupon code "${parsed.cleanCode}" conflicts with an existing coupon` });
    }
  },

  async togglePromo(req, res) {
    const id = Number(req.params.id);
    const existing = await db.get('SELECT * FROM promo_codes WHERE id = ?', id);
    if (!existing) return res.status(404).json({ error: 'Promo code not found' });

    const nextActive =
      req.body?.active !== undefined ? (req.body.active ? 1 : 0) : existing.active ? 0 : 1;
    await db.run('UPDATE promo_codes SET active = ? WHERE id = ?', nextActive, id);

    const updated = await db.get('SELECT * FROM promo_codes WHERE id = ?', id);
    return res.json(formatPromoRow(updated));
  },

  async deletePromo(req, res) {
    const id = Number(req.params.id);
    await db.run('DELETE FROM promo_codes WHERE id = ?', id);
    return res.json({ deleted: true, id });
  },

  // ==================== 7. SUPPORT TICKETS & NEWSLETTER ====================
  async submitSupportTicket(req, res) {
    const { name, email, message } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanMessage = String(message || '').trim();

    if (cleanName.length < 2 || !cleanEmail || cleanMessage.length < 5) {
      return res
        .status(400)
        .json({ error: 'Name (2+ chars), valid email, and message (5+ chars) are required' });
    }
    if (!EMAIL_REGEX.test(cleanEmail) || cleanEmail.length > 160) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }
    if (cleanName.length > 100 || cleanMessage.length > 2000) {
      return res
        .status(400)
        .json({ error: 'Name (max 100 chars) or message (max 2000 chars) exceeds maximum length' });
    }

    let ticketNumber = '';
    for (let i = 0; i < 8; i++) {
      const candidate = `TKT-${Math.floor(1000 + Math.random() * 9000)}`;
      if (!(await db.get('SELECT 1 FROM support_tickets WHERE ticket_number = ?', candidate))) {
        ticketNumber = candidate;
        break;
      }
    }
    if (!ticketNumber) ticketNumber = `TKT-${Date.now().toString().slice(-6)}`;

    const result = await db.run(
      'INSERT INTO support_tickets (ticket_number, name, email, message, status) VALUES (?, ?, ?, ?, ?)',
      ticketNumber,
      cleanName,
      cleanEmail,
      cleanMessage,
      'open'
    );

    return res.status(201).json({
      id: Number(result.lastInsertRowid),
      ticketId: ticketNumber,
      status: 'received',
    });
  },

  async getTickets(_req, res) {
    const rows = await db.all('SELECT * FROM support_tickets ORDER BY id DESC');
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

  async replyTicket(req, res) {
    const id = Number(req.params.id);
    const existing = await db.get('SELECT * FROM support_tickets WHERE id = ?', id);
    if (!existing) return res.status(404).json({ error: 'Ticket not found' });

    const allowedTicketStatuses = ['open', 'in_progress', 'resolved'];
    const status = req.body?.status || existing.status;
    if (!allowedTicketStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid ticket status' });
    }
    const adminReply =
      req.body?.adminReply !== undefined
        ? String(req.body.adminReply).trim().slice(0, 2000)
        : existing.admin_reply;

    await db.run(
      `
        UPDATE support_tickets
        SET status = ?, admin_reply = ?, updated_at = datetime('now')
        WHERE id = ?
      `,
      status,
      adminReply,
      id
    );

    const updated = await db.get('SELECT * FROM support_tickets WHERE id = ?', id);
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

  async subscribeNewsletter(req, res) {
    const { email } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || cleanEmail.length > 160 || !EMAIL_REGEX.test(cleanEmail)) {
      return res.status(400).json({ error: 'Valid email address is required' });
    }
    await db.run('INSERT OR IGNORE INTO newsletter_subscribers (email) VALUES (?)', cleanEmail);
    return res.status(201).json({ subscribed: true, email: cleanEmail });
  },

  // ==================== 8. PRODUCT REVIEWS MODERATION ====================
  async getAdminReviews(req, res) {
    const { search = '', rating = 'all', productId = '' } = req.query || {};

    const summaryRow = await db.get(`
      SELECT
        COUNT(*) AS totalReviews,
        COALESCE(ROUND(AVG(rating), 2), 0) AS averageRating,
        COALESCE(SUM(CASE WHEN rating = 5 THEN 1 ELSE 0 END), 0) AS fiveStarCount,
        COALESCE(SUM(CASE WHEN rating <= 3 THEN 1 ELSE 0 END), 0) AS lowRatingCount,
        COUNT(DISTINCT product_id) AS reviewedProductsCount
      FROM product_reviews
    `);

    let sql = `
      SELECT
        pr.id,
        pr.product_id,
        pr.author_name,
        pr.rating,
        pr.comment,
        pr.created_at,
        p.name AS product_name,
        p.sku AS product_sku,
        p.image AS product_image,
        p.category AS product_category
      FROM product_reviews pr
      LEFT JOIN products p ON p.id = pr.product_id
      WHERE 1=1
    `;
    const params = [];

    if (productId && Number.isFinite(Number(productId)) && Number(productId) > 0) {
      sql += ' AND pr.product_id = ?';
      params.push(Number(productId));
    }
    if (rating && rating !== 'all') {
      if (rating === 'low') {
        sql += ' AND pr.rating <= 3';
      } else if (Number.isFinite(Number(rating))) {
        sql += ' AND pr.rating = ?';
        params.push(Number(rating));
      }
    }
    if (search && String(search).trim()) {
      const q = `%${String(search).trim().toLowerCase()}%`;
      sql +=
        " AND (LOWER(pr.author_name) LIKE ? OR LOWER(pr.comment) LIKE ? OR LOWER(COALESCE(p.name, '')) LIKE ? OR LOWER(COALESCE(p.sku, '')) LIKE ?)";
      params.push(q, q, q, q);
    }

    sql += ' ORDER BY pr.id DESC';
    const rows = await db.all(sql, ...params);

    return res.json({
      summary: {
        totalReviews: Number(summaryRow?.totalReviews || 0),
        averageRating: Number(summaryRow?.averageRating || 0),
        fiveStarCount: Number(summaryRow?.fiveStarCount || 0),
        lowRatingCount: Number(summaryRow?.lowRatingCount || 0),
        reviewedProductsCount: Number(summaryRow?.reviewedProductsCount || 0),
      },
      reviews: rows.map((r) => ({
        id: r.id,
        productId: r.product_id,
        productName: r.product_name || `Product #${r.product_id}`,
        productSku: r.product_sku || `AUX-SKU-${String(r.product_id).padStart(4, '0')}`,
        productImage: r.product_image || '/images/hero-obsidian.jpg',
        productCategory: r.product_category || 'Catalog',
        authorName: r.author_name,
        rating: Number(r.rating),
        comment: r.comment,
        createdAt: r.created_at,
      })),
    });
  },

  async deleteAdminReview(req, res) {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid review ID' });
    }

    const existing = await db.get('SELECT * FROM product_reviews WHERE id = ?', id);
    if (!existing) {
      return res.status(404).json({ error: 'Review not found' });
    }

    await db.transaction(async (tx) => {
      await tx.run('DELETE FROM product_reviews WHERE id = ?', id);

      const prodRow = await tx.get(
        'SELECT id, reviews, rating FROM products WHERE id = ?',
        Number(existing.product_id)
      );

      if (prodRow) {
        const rem = await tx.get(
          'SELECT COUNT(*) AS cnt, AVG(rating) AS avgRating FROM product_reviews WHERE product_id = ?',
          Number(existing.product_id)
        );
        const remCnt = Number(rem?.cnt || 0);
        const prevReviews = Math.max(0, Number(prodRow.reviews || 0));
        const nextReviews = Math.max(remCnt, Math.max(0, prevReviews - 1));

        let nextRating = 4.8;
        if (remCnt > 0 && prevReviews <= remCnt + 1) {
          nextRating = Math.round(Number(rem.avgRating) * 10) / 10;
        } else if (nextReviews > 0 && prevReviews > 1) {
          const rawAvg =
            (Number(prodRow.rating || 4.8) * prevReviews - Number(existing.rating || 5)) /
            nextReviews;
          nextRating = Math.min(5, Math.max(1, Math.round(rawAvg * 10) / 10));
        }

        await tx.run(
          "UPDATE products SET reviews = ?, rating = ?, updated_at = datetime('now') WHERE id = ?",
          nextReviews,
          nextRating,
          Number(existing.product_id)
        );
      }
    });

    return res.json({
      deleted: true,
      id,
      productId: Number(existing.product_id),
    });
  },
};
