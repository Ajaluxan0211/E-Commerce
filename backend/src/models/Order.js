import db from '../config/database.js';

export const ALLOWED_ORDER_STATUSES = [
  'pending_verification',
  'verified',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

export const ALLOWED_PAYMENT_STATUSES = ['paid', 'pending', 'refunded'];

export function hydrateOrder(orderRow) {
  if (!orderRow) return null;

  const items = db
    .prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC')
    .all(orderRow.id)
    .map((item) => ({
      id: item.id,
      productId: item.product_id,
      name: item.product_name,
      image: item.product_image,
      selectedColor: item.selected_color,
      price: Number(item.unit_price),
      quantity: Number(item.quantity),
    }));

  const paymentRow = db
    .prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1')
    .get(orderRow.id);

  return {
    id: orderRow.id,
    orderId: orderRow.order_number,
    orderNumber: orderRow.order_number,
    userId: orderRow.user_id,
    customer: {
      fullName: orderRow.customer_name,
      email: orderRow.customer_email,
      phone: orderRow.customer_phone,
      address: orderRow.shipping_address,
      city: orderRow.shipping_city,
    },
    paymentMethod: orderRow.payment_method,
    paymentStatus: orderRow.payment_status || paymentRow?.status || 'paid',
    payment: paymentRow
      ? {
          id: paymentRow.id,
          transactionId: paymentRow.transaction_id,
          method: paymentRow.method,
          amount: Number(paymentRow.amount),
          status: paymentRow.status,
          cardLast4: paymentRow.card_last4,
          paidAt: paymentRow.paid_at,
        }
      : null,
    subtotal: Number(orderRow.subtotal),
    discount: Number(orderRow.discount),
    promoCode: orderRow.promo_code,
    shippingCost: Number(orderRow.shipping_cost),
    total: Number(orderRow.total),
    status: orderRow.status,
    isVerified: Boolean(orderRow.is_verified),
    verifiedAt: orderRow.verified_at,
    trackingNumber: orderRow.tracking_number,
    deliveryNotes: orderRow.delivery_notes,
    estimatedDelivery: orderRow.estimated_delivery,
    deliveredAt: orderRow.delivered_at,
    createdAt: orderRow.created_at,
    updatedAt: orderRow.updated_at,
    items,
  };
}

export const OrderModel = {
  create({ userId = null, items = [], promoCode = null, customer = {}, payment = {} }) {
    let subtotal = 0;
    const resolvedItems = [];

    for (const item of items) {
      const qty = Math.max(1, Number(item.quantity) || 1);
      const prod = item.id
        ? db
            .prepare('SELECT id, name, price, stock, image FROM products WHERE id = ?')
            .get(Number(item.id))
        : null;

      if (prod) {
        if (prod.stock < qty) {
          throw new Error(`Insufficient stock for "${prod.name}" (${prod.stock} left)`);
        }
        const unitPrice = Number(item.price) > 0 ? Number(item.price) : Number(prod.price);
        subtotal += unitPrice * qty;
        resolvedItems.push({
          productId: prod.id,
          name: item.name || prod.name,
          image: item.image || prod.image,
          selectedColor: item.selectedColor || '#17191f',
          unitPrice,
          quantity: qty,
        });
      } else {
        const unitPrice = Number(item.price) || 0;
        subtotal += unitPrice * qty;
        resolvedItems.push({
          productId: null,
          name: item.name || 'Aurexa Item',
          image: item.image || '/images/hero-obsidian.jpg',
          selectedColor: item.selectedColor || '#17191f',
          unitPrice,
          quantity: qty,
        });
      }
    }

    let discount = 0;
    let appliedPromo = null;
    if (promoCode) {
      const promo = db
        .prepare('SELECT * FROM promo_codes WHERE UPPER(code) = ? AND active = 1')
        .get(String(promoCode).trim().toUpperCase());
      if (promo && subtotal >= Number(promo.min_order)) {
        discount = Math.round(((subtotal * Number(promo.discount_percent)) / 100) * 100) / 100;
        appliedPromo = promo.code;
        db.prepare('UPDATE promo_codes SET usage_count = usage_count + 1 WHERE id = ?').run(
          promo.id
        );
      }
    }

    const thresholdRow = db
      .prepare("SELECT value FROM site_settings WHERE key = 'free_shipping_threshold'")
      .get();
    const freeThreshold = thresholdRow ? Number(thresholdRow.value) : 150;
    const shippingCost = subtotal >= freeThreshold || subtotal === 0 ? 0 : 12;
    const total = Math.max(0, Math.round((subtotal - discount + shippingCost) * 100) / 100);

    const orderNumber = `AUX-${Math.floor(100000 + Math.random() * 900000)}`;
    const method = payment.method || 'Credit / Debit Card';
    const payStatus = method === 'Cash on Delivery' ? 'pending' : 'paid';
    const cardLast4 = payment.cardLast4 ? String(payment.cardLast4).slice(-4) : '';
    const txnId = `TXN-${Math.floor(1000000 + Math.random() * 9000000)}`;

    db.exec('BEGIN');
    try {
      const orderRes = db
        .prepare(`
          INSERT INTO orders (
            order_number, user_id, customer_name, customer_email, customer_phone,
            shipping_address, shipping_city, payment_method, payment_status,
            subtotal, discount, promo_code, shipping_cost, total,
            status, is_verified, delivery_notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_verification', 0, ?)
        `)
        .run(
          orderNumber,
          userId,
          String(customer.fullName).trim(),
          String(customer.email).trim().toLowerCase(),
          String(customer.phone || '').trim(),
          String(customer.address).trim(),
          String(customer.city).trim(),
          method,
          payStatus,
          subtotal,
          discount,
          appliedPromo,
          shippingCost,
          total,
          'Order received — awaiting admin verification'
        );

      const orderId = Number(orderRes.lastInsertRowid);

      db.prepare(`
        INSERT INTO payments (transaction_id, order_id, method, amount, status, card_last4, paid_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        txnId,
        orderId,
        method,
        total,
        payStatus,
        cardLast4,
        payStatus === 'paid' ? new Date().toISOString() : null
      );

      const insertItem = db.prepare(`
        INSERT INTO order_items (
          order_id, product_id, product_name, product_image, selected_color, unit_price, quantity
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const deductStock = db.prepare(`
        UPDATE products
        SET stock = MAX(0, stock - ?),
            in_stock = CASE WHEN (stock - ?) > 0 THEN 1 ELSE 0 END,
            updated_at = datetime('now')
        WHERE id = ?
      `);

      for (const ri of resolvedItems) {
        insertItem.run(
          orderId,
          ri.productId,
          ri.name,
          ri.image,
          ri.selectedColor,
          ri.unitPrice,
          ri.quantity
        );
        if (ri.productId) {
          deductStock.run(ri.quantity, ri.quantity, ri.productId);
        }
      }

      db.exec('COMMIT');
      return this.findById(orderId);
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },

  findById(id) {
    const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(Number(id));
    return hydrateOrder(row);
  },

  findByOrderNumber(orderNumber) {
    const code = String(orderNumber || '').trim().toUpperCase();
    const row = db.prepare('SELECT * FROM orders WHERE UPPER(order_number) = ?').get(code);
    return hydrateOrder(row);
  },

  findByUser(userId, email) {
    const rows = db
      .prepare(
        'SELECT * FROM orders WHERE user_id = ? OR LOWER(customer_email) = LOWER(?) ORDER BY id DESC'
      )
      .all(Number(userId), String(email));
    return rows.map(hydrateOrder);
  },

  findAll(status = 'all') {
    const rows =
      status && status !== 'all'
        ? db.prepare('SELECT * FROM orders WHERE status = ? ORDER BY id DESC').all(String(status))
        : db.prepare('SELECT * FROM orders ORDER BY id DESC').all();
    return rows.map(hydrateOrder);
  },

  updateStatusAndPayment(id, payload) {
    const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(Number(id));
    if (!existing) return null;

    const {
      status = existing.status,
      paymentStatus = existing.payment_status,
      trackingNumber = existing.tracking_number,
      deliveryNotes = existing.delivery_notes,
      estimatedDelivery = existing.estimated_delivery,
    } = payload;

    const wasCancelled = existing.status === 'cancelled';
    const nowCancelling = status === 'cancelled' && !wasCancelled;

    const isVerified =
      status !== 'pending_verification' && status !== 'cancelled'
        ? 1
        : status === 'cancelled'
          ? existing.is_verified
          : 0;

    const verifiedAt =
      isVerified && !existing.verified_at ? new Date().toISOString() : existing.verified_at;

    const deliveredAt =
      status === 'delivered' && !existing.delivered_at
        ? new Date().toISOString()
        : status !== 'delivered'
          ? null
          : existing.delivered_at;

    const resolvedPayStatus = nowCancelling && existing.payment_status === 'paid'
      ? 'refunded'
      : paymentStatus;

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE orders SET
          status = ?,
          payment_status = ?,
          is_verified = ?,
          verified_at = ?,
          tracking_number = ?,
          delivery_notes = ?,
          estimated_delivery = ?,
          delivered_at = ?,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(
        status,
        resolvedPayStatus,
        isVerified,
        verifiedAt,
        String(trackingNumber || '').trim(),
        String(deliveryNotes || '').trim(),
        String(estimatedDelivery || '3–5 Business Days').trim(),
        deliveredAt,
        Number(id)
      );

      db.prepare('UPDATE payments SET status = ? WHERE order_id = ?').run(
        resolvedPayStatus,
        Number(id)
      );

      if (nowCancelling) {
        const orderItems = db
          .prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?')
          .all(Number(id));
        const restoreStmt = db.prepare(`
          UPDATE products
          SET stock = stock + ?, in_stock = 1, updated_at = datetime('now')
          WHERE id = ?
        `);
        for (const oi of orderItems) {
          if (oi.product_id) restoreStmt.run(oi.quantity, oi.product_id);
        }
      }

      db.exec('COMMIT');
      return this.findById(id);
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },
};
