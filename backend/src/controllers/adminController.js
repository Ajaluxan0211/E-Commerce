import db from '../config/database.js';
import { formatProduct } from '../models/Product.js';
import { UserModel } from '../models/User.js';

export const adminController = {
  getDashboardStats(_req, res) {
    const revenueRow = db
      .prepare("SELECT COALESCE(SUM(total), 0) AS revenue FROM orders WHERE status != 'cancelled'")
      .get();

    const paidRevenueRow = db
      .prepare(
        "SELECT COALESCE(SUM(total), 0) AS revenue FROM orders WHERE status != 'cancelled' AND payment_status = 'paid'"
      )
      .get();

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
    const deliveredOrders = db
      .prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'delivered'")
      .get().cnt;
    const cancelledOrders = db
      .prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'cancelled'")
      .get().cnt;

    const totalProducts = db.prepare('SELECT COUNT(*) AS cnt FROM products').get().cnt;
    const totalCategories = db.prepare('SELECT COUNT(*) AS cnt FROM categories').get().cnt;
    const lowStockRows = db
      .prepare('SELECT * FROM products WHERE stock <= 10 ORDER BY stock ASC')
      .all()
      .map(formatProduct);

    const totalCustomers = db
      .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'customer'")
      .get().cnt;
    const openTickets = db
      .prepare("SELECT COUNT(*) AS cnt FROM support_tickets WHERE status != 'resolved'")
      .get().cnt;

    const categoryBreakdown = db
      .prepare(`
        SELECT category, COUNT(*) AS productCount, SUM(stock) AS totalStock, ROUND(AVG(price), 2) AS avgPrice
        FROM products
        GROUP BY category
        ORDER BY productCount DESC
      `)
      .all();

    return res.json({
      revenue: Math.round(Number(revenueRow.revenue) * 100) / 100,
      paidRevenue: Math.round(Number(paidRevenueRow.revenue) * 100) / 100,
      orders: {
        total: Number(totalOrders),
        pendingVerification: Number(pendingVerification),
        verified: Number(verifiedOrders),
        inTransit: Number(inTransitOrders),
        delivered: Number(deliveredOrders),
        cancelled: Number(cancelledOrders),
      },
      products: {
        total: Number(totalProducts),
        categories: Number(totalCategories),
        lowStockCount: lowStockRows.length,
        lowStockItems: lowStockRows,
        categoryBreakdown,
      },
      customers: {
        total: Number(totalCustomers),
      },
      support: {
        openTickets: Number(openTickets),
      },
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

  // Customer Accounts
  getUsers(_req, res) {
    return res.json(UserModel.listAllWithStats());
  },

  updateUser(req, res) {
    const targetId = Number(req.params.id);
    if (targetId === req.user.id && req.body?.active === false) {
      return res.status(400).json({ error: 'Cannot suspend your own active admin account' });
    }
    const updated = UserModel.updateByAdmin(targetId, req.body || {});
    if (!updated) return res.status(404).json({ error: 'User not found' });
    return res.json(updated);
  },

  deleteUser(req, res) {
    const targetId = Number(req.params.id);
    if (targetId === req.user.id) {
      return res.status(400).json({ error: 'Cannot delete your own active admin account' });
    }
    UserModel.deleteById(targetId);
    return res.json({ deleted: true, id: targetId });
  },

  // Image Upload
  uploadImage(req, res) {
    if (!req.file) {
      return res.status(400).json({ error: 'No image file uploaded' });
    }
    return res.status(201).json({
      imageUrl: `/uploads/${req.file.filename}`,
    });
  },

  // Site Settings
  getSettings(_req, res) {
    const rows = db.prepare('SELECT key, value FROM site_settings').all();
    const settings = {};
    for (const r of rows) settings[r.key] = r.value;
    return res.json(settings);
  },

  updateSettings(req, res) {
    const entries = Object.entries(req.body || {});
    const upsert = db.prepare(
      'INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    );
    for (const [k, v] of entries) {
      upsert.run(String(k), String(v));
    }
    const rows = db.prepare('SELECT key, value FROM site_settings').all();
    const settings = {};
    for (const r of rows) settings[r.key] = r.value;
    return res.json(settings);
  },

  // Promos
  getPublicPromos(_req, res) {
    const rows = db
      .prepare('SELECT code, discount_percent, min_order FROM promo_codes WHERE active = 1 ORDER BY discount_percent DESC')
      .all();
    return res.json(
      rows.map((r) => ({
        code: r.code,
        discountPercent: Number(r.discount_percent),
        minOrder: Number(r.min_order),
      }))
    );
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
    if (Number(subtotal) < Number(promo.min_order)) {
      return res.status(400).json({
        error: `Minimum order of $${Number(promo.min_order).toFixed(0)} required for ${promo.code}`,
      });
    }

    return res.json({
      code: promo.code,
      discountPercent: Number(promo.discount_percent),
      discountRate: Number(promo.discount_percent) / 100,
      minOrder: Number(promo.min_order),
    });
  },

  getAllPromos(_req, res) {
    const rows = db.prepare('SELECT * FROM promo_codes ORDER BY id DESC').all();
    return res.json(
      rows.map((r) => ({
        id: r.id,
        code: r.code,
        discountPercent: Number(r.discount_percent),
        minOrder: Number(r.min_order),
        active: Boolean(r.active),
        usageCount: Number(r.usage_count),
        createdAt: r.created_at,
      }))
    );
  },

  createPromo(req, res) {
    const { code, discountPercent, minOrder = 0 } = req.body || {};
    if (!code || !discountPercent) {
      return res.status(400).json({ error: 'Code and discount percentage are required' });
    }
    const cleanCode = String(code).trim().toUpperCase();
    const pct = Math.min(90, Math.max(1, Number(discountPercent)));

    try {
      const result = db
        .prepare(
          'INSERT INTO promo_codes (code, discount_percent, min_order, active) VALUES (?, ?, ?, 1)'
        )
        .run(cleanCode, pct, Math.max(0, Number(minOrder) || 0));

      const created = db
        .prepare('SELECT * FROM promo_codes WHERE id = ?')
        .get(Number(result.lastInsertRowid));

      return res.status(201).json({
        id: created.id,
        code: created.code,
        discountPercent: Number(created.discount_percent),
        minOrder: Number(created.min_order),
        active: Boolean(created.active),
        usageCount: Number(created.usage_count),
      });
    } catch {
      return res.status(409).json({ error: `Promo code ${cleanCode} already exists` });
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
    return res.json({
      id: updated.id,
      code: updated.code,
      discountPercent: Number(updated.discount_percent),
      minOrder: Number(updated.min_order),
      active: Boolean(updated.active),
      usageCount: Number(updated.usage_count),
    });
  },

  deletePromo(req, res) {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM promo_codes WHERE id = ?').run(id);
    return res.json({ deleted: true, id });
  },

  // Support Tickets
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
      req.body?.adminReply !== undefined ? String(req.body.adminReply).trim() : existing.admin_reply;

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

  // Newsletter
  subscribeNewsletter(req, res) {
    const { email } = req.body || {};
    if (!email || !String(email).includes('@')) {
      return res.status(400).json({ error: 'Valid email address is required' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    db.prepare(
      'INSERT OR IGNORE INTO newsletter_subscribers (email) VALUES (?)'
    ).run(cleanEmail);
    return res.status(201).json({ subscribed: true, email: cleanEmail });
  },
};
