import crypto from 'node:crypto';
import db from '../config/database.js';
import { evaluatePromoRow } from '../utils/promoEvaluator.js';

export const ALLOWED_ORDER_STATUSES = [
  'pending_verification',
  'verified',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

export const VALID_STATUS_TRANSITIONS = {
  pending_verification: ['verified', 'cancelled'],
  verified: ['shipped', 'cancelled'],
  shipped: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

export const ALLOWED_PAYMENT_STATUSES = ['paid', 'pending', 'refunded'];
export const ALLOWED_DELIVERY_METHODS = ['standard', 'express'];

export async function hydrateOrder(orderRow) {
  if (!orderRow) return null;

  const [itemRows, paymentRow, historyRows] = await Promise.all([
    db.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC', orderRow.id),
    db.get('SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1', orderRow.id),
    db.all('SELECT * FROM order_status_history WHERE order_id = ? ORDER BY id ASC', orderRow.id),
  ]);

  const items = itemRows.map((item) => {
    let parsedVariations = {};
    try {
      parsedVariations = JSON.parse(item.selected_variations_json || '{}');
    } catch {
      parsedVariations = {};
    }
    const unitPrice = Number(item.unit_price);
    const quantity = Number(item.quantity);
    return {
      id: item.id,
      productId: item.product_id,
      name: item.product_name,
      image: item.product_image,
      selectedColor: item.selected_color,
      selectedVariations: parsedVariations,
      price: unitPrice,
      quantity,
      subtotal: Math.round(unitPrice * quantity * 100) / 100,
    };
  });

  const statusHistory =
    historyRows.length > 0
      ? historyRows.map((h) => ({
          id: h.id,
          fromStatus: h.from_status,
          toStatus: h.to_status,
          note: h.note || '',
          actorId: h.actor_id,
          actorName: h.actor_name || 'System',
          createdAt: h.created_at,
        }))
      : [
          {
            id: `init-${orderRow.id}`,
            fromStatus: null,
            toStatus: 'pending_verification',
            note: 'Order placed',
            actorName: orderRow.customer_name,
            createdAt: orderRow.created_at,
          },
          ...(orderRow.verified_at
            ? [
                {
                  id: `ver-${orderRow.id}`,
                  fromStatus: 'pending_verification',
                  toStatus: 'verified',
                  note: 'Order verified',
                  actorName: 'Administrator',
                  createdAt: orderRow.verified_at,
                },
              ]
            : []),
          ...(orderRow.delivered_at
            ? [
                {
                  id: `del-${orderRow.id}`,
                  fromStatus: 'out_for_delivery',
                  toStatus: 'delivered',
                  note: 'Order delivered',
                  actorName: 'Administrator',
                  createdAt: orderRow.delivered_at,
                },
              ]
            : []),
        ];

  const line1 = orderRow.shipping_address || '';
  const line2 = orderRow.address_line2 || '';
  const district = orderRow.shipping_district || '';
  const postalCode = orderRow.postal_code || '';
  const country = orderRow.shipping_country || 'United States';

  const formattedCityLine = [orderRow.shipping_city, district, postalCode, country]
    .filter(Boolean)
    .join(', ');

  return {
    id: orderRow.id,
    orderId: orderRow.order_number,
    orderNumber: orderRow.order_number,
    userId: orderRow.user_id,
    customer: {
      fullName: orderRow.customer_name,
      email: orderRow.customer_email,
      phone: orderRow.customer_phone,
      address: [line1, line2].filter(Boolean).join(', '),
      addressLine1: line1,
      addressLine2: line2,
      city: formattedCityLine || orderRow.shipping_city,
      cityName: orderRow.shipping_city,
      district,
      postalCode,
      country,
    },
    deliveryMethod: orderRow.delivery_method || 'standard',
    paymentMethod: orderRow.payment_method,
    paymentStatus: orderRow.payment_status || paymentRow?.status || 'pending',
    payment: paymentRow
      ? {
          id: paymentRow.id,
          transactionId: paymentRow.transaction_id,
          method: paymentRow.method,
          amount: Number(paymentRow.amount),
          status: paymentRow.status,
          paidAt: paymentRow.paid_at,
          verificationRef: paymentRow.verification_ref || '',
          verifiedBy: paymentRow.verified_by || null,
        }
      : null,
    originalSubtotal: Number(orderRow.original_subtotal || orderRow.subtotal),
    productDiscount: Number(orderRow.product_discount || 0),
    subtotal: Number(orderRow.subtotal),
    discount: Number(orderRow.discount),
    promoCode: orderRow.promo_code,
    shippingCost: Number(orderRow.shipping_cost),
    taxAmount: Number(orderRow.tax_amount || 0),
    total: Number(orderRow.total),
    status: orderRow.status,
    isVerified: Boolean(orderRow.is_verified),
    verifiedAt: orderRow.verified_at,
    trackingNumber: orderRow.tracking_number,
    deliveryNotes: orderRow.delivery_notes,
    estimatedDelivery: orderRow.estimated_delivery,
    deliveredAt: orderRow.delivered_at,
    stockRestored: Boolean(orderRow.stock_restored),
    statusHistory,
    createdAt: orderRow.created_at,
    updatedAt: orderRow.updated_at,
    items,
  };
}

export const OrderModel = {
  async findByIdempotencyKey(key) {
    if (!key) return null;
    const row = await db.get('SELECT * FROM orders WHERE idempotency_key = ?', String(key).trim());
    return hydrateOrder(row);
  },

  async create({
    userId = null,
    items = [],
    promoCode = null,
    deliveryMethod = 'standard',
    customer = {},
    payment = {},
    idempotencyKey = null,
  }) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('Cannot place an order with an empty cart');
    }

    const cleanDelivery = ALLOWED_DELIVERY_METHODS.includes(deliveryMethod)
      ? deliveryMethod
      : 'standard';

    const skuTotals = new Map();
    for (const item of items) {
      const pid = Number(item?.id);
      const qty = Math.floor(Number(item?.quantity) || 0);
      if (!Number.isInteger(pid) || pid < 1 || qty < 1) {
        throw new Error(`Invalid product or quantity for "${item?.name || 'item'}"`);
      }
      skuTotals.set(pid, (skuTotals.get(pid) || 0) + qty);
    }

    const addressLine1 = String(customer.addressLine1 || customer.address || '').trim();
    const addressLine2 = String(customer.addressLine2 || '').trim();
    const city = String(customer.city || '').trim();
    const district = String(customer.district || '').trim();
    const postalCode = String(customer.postalCode || '').trim();
    const country = String(customer.country || 'United States').trim();
    const cleanIdempotency = idempotencyKey ? String(idempotencyKey).trim() : null;
    const method = String(payment.method || 'Cash on Delivery').trim();
    const payStatus = 'pending';
    const initialNote =
      method === 'Bank Transfer' && payment.transferReference
        ? `Bank Transfer Ref: ${String(payment.transferReference).trim().slice(0, 120)} — awaiting verification`
        : 'Order received — awaiting admin verification';

    const createdOrderId = await db.transaction(async (tx) => {
      // 1. Verify real DB stock per SKU inside interactive write lock
      const dbProductsMap = new Map();
      for (const [pid, totalRequested] of skuTotals.entries()) {
        const prod = await tx.get(
          'SELECT id, sku, name, price, original_price, stock, in_stock, archived, image FROM products WHERE id = ?',
          pid
        );
        if (!prod || prod.archived) {
          throw new Error(`Product ID #${pid} is no longer available`);
        }
        if (!prod.in_stock || Number(prod.stock) <= 0) {
          throw new Error(`"${prod.name}" is currently out of stock`);
        }
        if (Number(prod.stock) < totalRequested) {
          throw new Error(
            `Insufficient stock for "${prod.name}" (${prod.stock} available, ${totalRequested} requested)`
          );
        }
        dbProductsMap.set(pid, prod);
      }

      // 2. Compute authoritative Original Subtotal, Sale Subtotal & Product Discounts from DB prices
      let originalSubtotal = 0;
      let subtotal = 0;
      const resolvedItems = [];

      for (const item of items) {
        const pid = Number(item.id);
        const qty = Math.floor(Number(item.quantity));
        const prod = dbProductsMap.get(pid);

        const unitPrice = Number(prod.price);
        const unitOriginal = Math.max(unitPrice, Number(prod.original_price) || unitPrice);

        originalSubtotal += unitOriginal * qty;
        subtotal += unitPrice * qty;

        const rawVars =
          item.selectedVariations && typeof item.selectedVariations === 'object'
            ? item.selectedVariations
            : {};
        const selectedVariations = {};
        for (const vk of ['size', 'model', 'storage']) {
          if (rawVars[vk] !== undefined && rawVars[vk] !== null && String(rawVars[vk]).trim()) {
            selectedVariations[vk] = String(rawVars[vk]).trim().slice(0, 80);
          }
        }

        resolvedItems.push({
          productId: prod.id,
          sku: prod.sku || `AUX-SKU-${String(prod.id).padStart(4, '0')}`,
          name: prod.name,
          image: String(item.image || prod.image || '/images/hero-obsidian.jpg').trim().slice(0, 255),
          selectedColor: String(item.selectedColor || '#17191f').trim().slice(0, 32),
          selectedVariations,
          unitPrice,
          quantity: qty,
        });
      }

      originalSubtotal = Math.round(originalSubtotal * 100) / 100;
      subtotal = Math.round(subtotal * 100) / 100;
      const productDiscount = Math.max(
        0,
        Math.round((originalSubtotal - subtotal) * 100) / 100
      );

      // 3. Load single site_settings source of truth
      const settingsRows = await tx.all('SELECT key, value FROM site_settings');
      const settingsMap = Object.fromEntries(settingsRows.map((r) => [r.key, r.value]));
      const currencySymbol = settingsMap.currency_symbol || '$';
      const freeThreshold =
        settingsMap.free_shipping_threshold !== undefined
          ? Number(settingsMap.free_shipping_threshold)
          : 150;
      const standardFee =
        settingsMap.standard_shipping_fee !== undefined
          ? Number(settingsMap.standard_shipping_fee)
          : 12;
      const expressFee =
        settingsMap.express_shipping_fee !== undefined
          ? Number(settingsMap.express_shipping_fee)
          : 24;
      const taxRatePercent =
        settingsMap.tax_rate_percent !== undefined
          ? Math.max(0, Number(settingsMap.tax_rate_percent) || 0)
          : 0;

      // 4. Strictly validate & atomically claim coupon usage inside transaction
      let discount = 0;
      let appliedPromo = null;
      if (promoCode && String(promoCode).trim() !== '') {
        const cleanPromo = String(promoCode).trim().toUpperCase();
        const promoRow = await tx.get(
          'SELECT * FROM promo_codes WHERE UPPER(code) = ?',
          cleanPromo
        );

        const evalResult = evaluatePromoRow(promoRow, subtotal, new Date(), currencySymbol);
        if (!evalResult.valid) {
          throw new Error(evalResult.error);
        }

        const claimRes = await tx.run(
          'UPDATE promo_codes SET usage_count = usage_count + 1 WHERE id = ? AND active = 1 AND (usage_limit IS NULL OR usage_limit <= 0 OR usage_count < usage_limit)',
          promoRow.id
        );
        if (!claimRes.changes) {
          throw new Error(`Coupon ${evalResult.promo.code} has reached its maximum usage limit`);
        }

        discount = evalResult.discountAmount;
        appliedPromo = evalResult.promo.code;
      }

      // 5. Compute authoritative Delivery Charges, Taxes & Final Total
      const discountedSubtotal = Math.max(0, Math.round((subtotal - discount) * 100) / 100);

      let shippingCost = 0;
      let estimatedDelivery = '3–5 Business Days';
      if (cleanDelivery === 'express') {
        shippingCost =
          discountedSubtotal === 0
            ? 0
            : discountedSubtotal >= freeThreshold
              ? standardFee
              : expressFee;
        estimatedDelivery = '1–2 Business Days (Express Priority)';
      } else {
        shippingCost =
          discountedSubtotal >= freeThreshold || discountedSubtotal === 0 ? 0 : standardFee;
        estimatedDelivery = '3–5 Business Days (Standard)';
      }

      const taxAmount = Math.round(((discountedSubtotal * taxRatePercent) / 100) * 100) / 100;
      const total = Math.max(
        0,
        Math.round((discountedSubtotal + shippingCost + taxAmount) * 100) / 100
      );

      // Generate collision-free Order Number and Payment Transaction ID
      let orderNumber = '';
      for (let attempt = 0; attempt < 10; attempt++) {
        const candidate = `AUX-${crypto.randomInt(100000, 1000000)}`;
        const exists = await tx.get('SELECT 1 FROM orders WHERE order_number = ?', candidate);
        if (!exists) {
          orderNumber = candidate;
          break;
        }
      }
      if (!orderNumber) {
        orderNumber = `AUX-${Date.now().toString().slice(-6)}${crypto.randomInt(10, 99)}`;
      }

      let txnId = '';
      for (let attempt = 0; attempt < 10; attempt++) {
        const candidate = `TXN-${crypto.randomInt(1000000, 10000000)}`;
        const exists = await tx.get('SELECT 1 FROM payments WHERE transaction_id = ?', candidate);
        if (!exists) {
          txnId = candidate;
          break;
        }
      }
      if (!txnId) {
        txnId = `TXN-${Date.now()}`;
      }

      const orderRes = await tx.run(
        `
          INSERT INTO orders (
            order_number, user_id, customer_name, customer_email, customer_phone,
            shipping_address, address_line2, shipping_city, shipping_district, postal_code, shipping_country,
            delivery_method, payment_method, payment_status,
            original_subtotal, product_discount, subtotal, discount, promo_code,
            shipping_cost, tax_amount, total,
            status, is_verified, stock_restored, estimated_delivery, delivery_notes, idempotency_key
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_verification', 0, 0, ?, ?, ?)
        `,
        orderNumber,
        userId,
        String(customer.fullName).trim(),
        String(customer.email).trim().toLowerCase(),
        String(customer.phone).trim(),
        addressLine1,
        addressLine2,
        city,
        district,
        postalCode,
        country,
        cleanDelivery,
        method,
        payStatus,
        originalSubtotal,
        productDiscount,
        subtotal,
        discount,
        appliedPromo,
        shippingCost,
        taxAmount,
        total,
        estimatedDelivery,
        initialNote,
        cleanIdempotency
      );

      const orderId = Number(orderRes.lastInsertRowid);

      await tx.run(
        `
          INSERT INTO payments (transaction_id, order_id, method, amount, status, card_last4, paid_at, verification_ref)
          VALUES (?, ?, ?, ?, ?, '', NULL, ?)
        `,
        txnId,
        orderId,
        method,
        total,
        payStatus,
        payment.transferReference ? String(payment.transferReference).trim().slice(0, 120) : ''
      );

      await tx.run(
        `
          INSERT INTO order_status_history (
            order_id, from_status, to_status, note, actor_id, actor_name
          ) VALUES (?, NULL, 'pending_verification', ?, ?, ?)
        `,
        orderId,
        initialNote,
        userId,
        String(customer.fullName).trim()
      );

      for (const ri of resolvedItems) {
        await tx.run(
          `
            INSERT INTO order_items (
              order_id, product_id, product_name, product_image, selected_color, selected_variations_json, unit_price, quantity
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `,
          orderId,
          ri.productId,
          ri.name,
          ri.image,
          ri.selectedColor,
          JSON.stringify(ri.selectedVariations || {}),
          ri.unitPrice,
          ri.quantity
        );
      }

      // Record exact SKU stock deductions once per SKU with strict non-negative guard
      for (const [pid, totalQty] of skuTotals.entries()) {
        const prodSnap = dbProductsMap.get(pid);
        const prevStock = Number(prodSnap.stock || 0);
        const nextStock = prevStock - totalQty;
        const deductRes = await tx.run(
          `
            UPDATE products
            SET stock = stock - ?,
                in_stock = CASE WHEN (stock - ?) > 0 AND COALESCE(archived, 0) = 0 THEN 1 ELSE 0 END,
                updated_at = datetime('now')
            WHERE id = ? AND COALESCE(archived, 0) = 0 AND in_stock = 1 AND stock >= ?
          `,
          totalQty,
          totalQty,
          pid,
          totalQty
        );
        if (!deductRes.changes) {
          throw new Error(`Insufficient stock for "${prodSnap.name}" during checkout confirmation`);
        }
        await tx.run(
          `
            INSERT INTO stock_movements (
              product_id, sku, previous_stock, change_qty, new_stock, reason, note, admin_id, admin_name
            ) VALUES (?, ?, ?, ?, ?, 'customer_order', ?, ?, ?)
          `,
          pid,
          prodSnap.sku || `AUX-SKU-${String(pid).padStart(4, '0')}`,
          prevStock,
          -totalQty,
          nextStock,
          `Order ${orderNumber}`,
          userId,
          String(customer.fullName).trim()
        );
      }

      return orderId;
    });

    return this.findById(createdOrderId);
  },

  async findById(id) {
    const row = await db.get('SELECT * FROM orders WHERE id = ?', Number(id));
    return hydrateOrder(row);
  },

  async findByOrderNumber(orderNumber) {
    const code = String(orderNumber || '').trim().toUpperCase();
    const row = await db.get('SELECT * FROM orders WHERE UPPER(order_number) = ?', code);
    return hydrateOrder(row);
  },

  async findByUser(userId, email) {
    const rows = await db.all(
      'SELECT * FROM orders WHERE user_id = ? OR (user_id IS NULL AND LOWER(customer_email) = LOWER(?)) ORDER BY id DESC',
      Number(userId),
      String(email || '')
    );
    return Promise.all(rows.map(hydrateOrder));
  },

  async queryByUser(
    userId,
    email,
    { search = '', status = 'all', sort = 'newest', page = 1, limit = 6 } = {}
  ) {
    const allOwned = await this.findByUser(userId, email);

    const statusCounts = {
      all: allOwned.length,
      pending_verification: 0,
      verified: 0,
      shipped: 0,
      out_for_delivery: 0,
      delivered: 0,
      cancelled: 0,
    };
    for (const o of allOwned) {
      if (statusCounts[o.status] !== undefined) {
        statusCounts[o.status] += 1;
      }
    }

    let filtered = allOwned;
    if (status && status !== 'all') {
      filtered = filtered.filter((o) => o.status === status);
    }

    const q = String(search || '').trim().toLowerCase();
    if (q) {
      filtered = filtered.filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          (o.items || []).some((it) => String(it.name || '').toLowerCase().includes(q))
      );
    }

    const sorted = [...filtered];
    if (sort === 'oldest') {
      sorted.sort((a, b) => a.id - b.id);
    } else if (sort === 'total_desc') {
      sorted.sort((a, b) => b.total - a.total);
    } else if (sort === 'total_asc') {
      sorted.sort((a, b) => a.total - b.total);
    } else {
      sorted.sort((a, b) => b.id - a.id);
    }

    const safeLimit = Math.min(50, Math.max(1, Number(limit) || 6));
    const total = sorted.length;
    const totalPages = Math.max(1, Math.ceil(total / safeLimit));
    const safePage = Math.min(totalPages, Math.max(1, Number(page) || 1));
    const offset = (safePage - 1) * safeLimit;

    return {
      orders: sorted.slice(offset, offset + safeLimit),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages,
      statusCounts,
    };
  },

  async findAll(status = 'all') {
    const rows =
      status && status !== 'all'
        ? await db.all('SELECT * FROM orders WHERE status = ? ORDER BY id DESC', String(status))
        : await db.all('SELECT * FROM orders ORDER BY id DESC');
    return Promise.all(rows.map(hydrateOrder));
  },

  async adminQuery({
    status = 'all',
    paymentStatus = 'all',
    search = '',
    dateFrom = '',
    dateTo = '',
  } = {}) {
    let sql = 'SELECT * FROM orders WHERE 1=1';
    const params = [];

    if (status && status !== 'all') {
      sql += ' AND status = ?';
      params.push(String(status));
    }
    if (paymentStatus && paymentStatus !== 'all') {
      sql += ' AND payment_status = ?';
      params.push(String(paymentStatus));
    }
    if (search && String(search).trim()) {
      const q = `%${String(search).trim().toLowerCase()}%`;
      sql +=
        ' AND (LOWER(order_number) LIKE ? OR LOWER(customer_name) LIKE ? OR LOWER(customer_email) LIKE ? OR LOWER(customer_phone) LIKE ?)';
      params.push(q, q, q, q);
    }
    if (dateFrom && String(dateFrom).trim()) {
      sql += ' AND date(created_at) >= date(?)';
      params.push(String(dateFrom).trim());
    }
    if (dateTo && String(dateTo).trim()) {
      sql += ' AND date(created_at) <= date(?)';
      params.push(String(dateTo).trim());
    }

    sql += ' ORDER BY id DESC';
    const rows = await db.all(sql, ...params);
    return Promise.all(rows.map(hydrateOrder));
  },

  async updateStatusAndPayment(id, payload, adminUser = null) {
    const existing = await db.get('SELECT * FROM orders WHERE id = ?', Number(id));
    if (!existing) return null;

    const {
      status = existing.status,
      paymentStatus = existing.payment_status,
      paymentVerificationRef,
      trackingNumber = existing.tracking_number,
      deliveryNotes = existing.delivery_notes,
      estimatedDelivery = existing.estimated_delivery,
    } = payload;

    // 1. Enforce valid order status transitions state machine
    if (status !== existing.status) {
      const allowedNext = VALID_STATUS_TRANSITIONS[existing.status] || [];
      if (!allowedNext.includes(status)) {
        const transErr = new Error(
          `Invalid status transition from "${existing.status}" to "${status}". Allowed next statuses: ${
            allowedNext.length ? allowedNext.join(', ') : 'none (terminal state)'
          }`
        );
        transErr.status = 400;
        throw transErr;
      }
    }

    const wasCancelled = existing.status === 'cancelled';
    const nowCancelling = status === 'cancelled' && !wasCancelled;

    // 2. Enforce verified payment record before marking an order as 'paid'
    const paymentRow = await db.get(
      'SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1',
      Number(id)
    );

    let resolvedPayStatus =
      nowCancelling && existing.payment_status === 'paid' ? 'refunded' : paymentStatus;

    let cleanVerificationRef = paymentRow?.verification_ref || '';
    if (resolvedPayStatus === 'paid' && existing.payment_status !== 'paid') {
      if (!paymentRow) {
        const noPayErr = new Error(
          'Cannot mark order as paid: no payment record exists for this order'
        );
        noPayErr.status = 400;
        throw noPayErr;
      }
      const refProvided = String(paymentVerificationRef || '').trim();
      if (!refProvided && !cleanVerificationRef) {
        const unverifiedPayErr = new Error(
          'Cannot mark order as paid without a verified payment settlement reference (e.g. receipt or bank slip ID)'
        );
        unverifiedPayErr.status = 400;
        throw unverifiedPayErr;
      }
      if (refProvided) {
        cleanVerificationRef = refProvided;
      }
    } else if (paymentVerificationRef !== undefined && String(paymentVerificationRef).trim()) {
      cleanVerificationRef = String(paymentVerificationRef).trim();
    }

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

    const shouldRestoreStock = nowCancelling && Number(existing.stock_restored || 0) === 0;
    const nextStockRestored =
      shouldRestoreStock || Number(existing.stock_restored || 0) === 1 ? 1 : 0;

    await db.transaction(async (tx) => {
      await tx.run(
        `
          UPDATE orders SET
            status = ?,
            payment_status = ?,
            is_verified = ?,
            verified_at = ?,
            tracking_number = ?,
            delivery_notes = ?,
            estimated_delivery = ?,
            delivered_at = ?,
            stock_restored = ?,
            updated_at = datetime('now')
          WHERE id = ?
        `,
        status,
        resolvedPayStatus,
        isVerified,
        verifiedAt,
        String(trackingNumber || '').trim(),
        String(deliveryNotes || '').trim(),
        String(estimatedDelivery || '3–5 Business Days').trim(),
        deliveredAt,
        nextStockRestored,
        Number(id)
      );

      if (paymentRow) {
        const nextPaidAt =
          resolvedPayStatus === 'paid'
            ? paymentRow.paid_at || new Date().toISOString()
            : paymentRow.paid_at;
        await tx.run(
          `
            UPDATE payments
            SET status = ?,
                paid_at = ?,
                verification_ref = ?,
                verified_by = COALESCE(?, verified_by)
            WHERE id = ?
          `,
          resolvedPayStatus,
          nextPaidAt,
          cleanVerificationRef,
          resolvedPayStatus === 'paid' ? adminUser?.id || null : null,
          paymentRow.id
        );
      }

      if (status !== existing.status || resolvedPayStatus !== existing.payment_status) {
        const histNote =
          status !== existing.status
            ? String(deliveryNotes || `Status updated to ${status}`).trim()
            : `Payment status updated to ${resolvedPayStatus}${
                cleanVerificationRef ? ` (Ref: ${cleanVerificationRef})` : ''
              }`;

        await tx.run(
          `
            INSERT INTO order_status_history (
              order_id, from_status, to_status, note, actor_id, actor_name
            ) VALUES (?, ?, ?, ?, ?, ?)
          `,
          Number(id),
          existing.status,
          status,
          histNote,
          adminUser?.id || null,
          adminUser?.name || 'Administrator'
        );
      }

      // 3. Single-execution stock restoration on cancellation + stock movement log
      if (shouldRestoreStock) {
        const orderItems = await tx.all(
          'SELECT product_id, quantity FROM order_items WHERE order_id = ?',
          Number(id)
        );

        const skuRestoreMap = new Map();
        for (const oi of orderItems) {
          if (oi.product_id) {
            const pid = Number(oi.product_id);
            skuRestoreMap.set(pid, (skuRestoreMap.get(pid) || 0) + Number(oi.quantity));
          }
        }

        for (const [pid, restoreQty] of skuRestoreMap.entries()) {
          const prodRow = await tx.get('SELECT id, sku, stock FROM products WHERE id = ?', pid);
          if (prodRow) {
            const prev = Number(prodRow.stock || 0);
            await tx.run(
              `
                UPDATE products
                SET stock = stock + ?,
                    in_stock = CASE WHEN COALESCE(archived, 0) = 0 THEN 1 ELSE 0 END,
                    updated_at = datetime('now')
                WHERE id = ?
              `,
              restoreQty,
              pid
            );
            await tx.run(
              `
                INSERT INTO stock_movements (
                  product_id, sku, previous_stock, change_qty, new_stock, reason, note, admin_id, admin_name
                ) VALUES (?, ?, ?, ?, ?, 'order_cancelled', ?, ?, ?)
              `,
              pid,
              prodRow.sku || `AUX-SKU-${String(pid).padStart(4, '0')}`,
              prev,
              restoreQty,
              prev + restoreQty,
              `Restored from cancelled order ${existing.order_number}`,
              adminUser?.id || null,
              adminUser?.name || 'Administrator'
            );
          }
        }
      }
    });

    return this.findById(id);
  },
};
