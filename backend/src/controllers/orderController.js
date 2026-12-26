import {
  OrderModel,
  ALLOWED_ORDER_STATUSES,
  ALLOWED_PAYMENT_STATUSES,
  ALLOWED_DELIVERY_METHODS,
} from '../models/Order.js';
import { UserModel } from '../models/User.js';
import { tryVerifyTokenSilent } from '../middleware/authMiddleware.js';

function toPublicTrackedOrder(order) {
  if (!order) return null;
  const cityOnly = order.customer?.cityName || order.customer?.city || '';
  const countryOnly = order.customer?.country || '';
  return {
    id: order.id,
    orderId: order.orderId,
    orderNumber: order.orderNumber,
    userId: null,
    isOwner: false,
    customer: {
      city: [cityOnly, countryOnly].filter(Boolean).join(', ') || cityOnly,
      cityName: cityOnly,
      country: countryOnly,
    },
    deliveryMethod: order.deliveryMethod,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    payment: order.payment
      ? {
          method: order.payment.method,
          amount: order.payment.amount,
          status: order.payment.status,
          paidAt: order.payment.paidAt,
        }
      : null,
    originalSubtotal: order.originalSubtotal,
    productDiscount: order.productDiscount,
    subtotal: order.subtotal,
    discount: order.discount,
    promoCode: order.promoCode,
    shippingCost: order.shippingCost,
    taxAmount: order.taxAmount,
    total: order.total,
    status: order.status,
    isVerified: order.isVerified,
    verifiedAt: order.verifiedAt,
    trackingNumber: order.trackingNumber,
    deliveryNotes: order.deliveryNotes,
    estimatedDelivery: order.estimatedDelivery,
    deliveredAt: order.deliveredAt,
    statusHistory: (order.statusHistory || []).map((h) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      note: h.note,
      actorName: h.fromStatus === null ? 'Customer' : h.actorName,
      createdAt: h.createdAt,
    })),
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    items: order.items,
  };
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CHARS_REGEX = /^[0-9+\-\s()]{7,25}$/;
const SUPPORTED_OFFLINE_PAYMENTS = ['Cash on Delivery', 'Bank Transfer'];

function validateCheckoutInput({ customer = {}, deliveryMethod = 'standard', payment = {} }) {
  const fullName = String(customer.fullName || '').trim();
  const email = String(customer.email || '').trim();
  const phone = String(customer.phone || '').trim();
  const addressLine1 = String(customer.addressLine1 || customer.address || '').trim();
  const city = String(customer.city || '').trim();
  const district = String(customer.district || '').trim();
  const postalCode = String(customer.postalCode || '').trim();
  const country = String(customer.country || '').trim();

  if (fullName.length < 2) {
    return 'Full name is required (at least 2 characters)';
  }
  if (!EMAIL_REGEX.test(email)) {
    return 'A valid email address is required';
  }
  const phoneDigits = phone.replace(/\D/g, '');
  if (!PHONE_CHARS_REGEX.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
    return 'A valid phone number (7–15 digits) is required';
  }
  if (addressLine1.length < 4) {
    return 'Shipping address line 1 is required';
  }
  if (city.length < 2) {
    return 'City is required';
  }
  if (district.length < 2) {
    return 'District / State is required';
  }
  if (postalCode.length < 3 || postalCode.length > 12) {
    return 'A valid postal code is required';
  }
  if (country.length < 2) {
    return 'Country is required';
  }
  if (!ALLOWED_DELIVERY_METHODS.includes(deliveryMethod)) {
    return `Unsupported delivery option: ${deliveryMethod}`;
  }

  const payMethod = String(payment.method || 'Cash on Delivery').trim();
  if (!SUPPORTED_OFFLINE_PAYMENTS.includes(payMethod)) {
    if (!process.env.PAYMENT_PROVIDER_SECRET) {
      return `Online payment provider for "${payMethod}" is not configured on this server. Please choose Cash on Delivery or Bank Transfer.`;
    }
  }

  // Never accept raw card credentials on the backend
  if (payment.cardNumber || payment.cvc || payment.cvv) {
    return 'Raw card credentials must not be sent directly to the order API';
  }

  return null;
}

export const orderController = {
  async createOrder(req, res) {
    const {
      userId: bodyUserId,
      items = [],
      promoCode = null,
      deliveryMethod = 'standard',
      customer = {},
      payment = {},
      idempotencyKey = null,
    } = req.body || {};

    // 1. Verify authenticated customer identity & prevent creating orders for other users
    let verifiedUserId = null;
    if (req.user) {
      const dbUser = await UserModel.findById(req.user.id);
      if (!dbUser) {
        return res.status(401).json({ error: 'Authenticated user account no longer exists' });
      }
      if (!dbUser.active) {
        return res.status(403).json({ error: 'This customer account is suspended' });
      }
      if (
        bodyUserId !== undefined &&
        bodyUserId !== null &&
        Number(bodyUserId) !== Number(dbUser.id)
      ) {
        return res
          .status(403)
          .json({ error: 'Forbidden: Cannot place an order on behalf of another user' });
      }
      verifiedUserId = dbUser.id;
    } else if (bodyUserId !== undefined && bodyUserId !== null) {
      return res
        .status(403)
        .json({ error: 'Authentication required to associate an order with a user account' });
    }

    // 2. Prevent duplicate order submissions via idempotency key
    const idemKey = idempotencyKey || req.headers['x-idempotency-key'] || null;
    if (idemKey) {
      const existingOrder = await OrderModel.findByIdempotencyKey(idemKey);
      if (existingOrder) {
        return res.status(409).json({
          error: 'This order has already been submitted',
          duplicate: true,
          orderNumber: existingOrder.orderNumber,
          order: existingOrder,
        });
      }
    }

    // 3. Validate cart contents & customer/shipping/payment fields
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Your cart is empty — add items before checking out' });
    }

    const validationError = validateCheckoutInput({ customer, deliveryMethod, payment });
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    // 4. Create order transactionally with authoritative DB prices & stock
    try {
      const created = await OrderModel.create({
        userId: verifiedUserId,
        items,
        promoCode,
        deliveryMethod,
        customer,
        payment,
        idempotencyKey: idemKey,
      });
      return res.status(201).json(created);
    } catch (err) {
      if (String(err.message || '').includes('UNIQUE constraint failed: orders.idempotency_key')) {
        return res.status(409).json({ error: 'Duplicate order submission prevented' });
      }
      return res.status(400).json({ error: err.message || 'Failed to place order' });
    }
  },

  async getMyOrders(req, res) {
    const { paginated, search, status, sort, page, limit } = req.query || {};
    if (paginated === '1' || paginated === 'true' || page !== undefined) {
      return res.json(
        await OrderModel.queryByUser(req.user.id, req.user.email, {
          search,
          status,
          sort,
          page,
          limit,
        })
      );
    }
    const list = await OrderModel.findByUser(req.user.id, req.user.email);
    return res.json(list);
  },

  async getMyOrderDetail(req, res) {
    const ref = String(req.params.orderRef || '').trim();
    if (!ref) {
      return res.status(400).json({ error: 'Order reference is required' });
    }

    const found = /^\d+$/.test(ref)
      ? await OrderModel.findById(Number(ref))
      : await OrderModel.findByOrderNumber(ref);

    if (!found) {
      return res.status(404).json({ error: `Order ${ref} not found` });
    }

    const ownsByUserId =
      found.userId !== null &&
      found.userId !== undefined &&
      Number(found.userId) === Number(req.user.id);
    const ownsLegacyGuestByEmail =
      (found.userId === null || found.userId === undefined) &&
      String(found.customer?.email || '').toLowerCase() ===
        String(req.user.email || '').toLowerCase();

    if (!ownsByUserId && !ownsLegacyGuestByEmail) {
      return res
        .status(403)
        .json({ error: 'Forbidden: You can only view orders belonging to your own account' });
    }

    return res.json(found);
  },

  async trackOrder(req, res) {
    const found = await OrderModel.findByOrderNumber(req.params.orderNumber);
    if (!found) {
      return res.status(404).json({ error: `Order ${req.params.orderNumber} not found` });
    }

    const caller = await tryVerifyTokenSilent(req);
    const isAdmin = caller?.role === 'admin';
    const isOwner = Boolean(
      caller &&
        ((found.userId !== null &&
          found.userId !== undefined &&
          Number(found.userId) === Number(caller.id)) ||
          ((found.userId === null || found.userId === undefined) &&
            String(found.customer?.email || '').toLowerCase() ===
              String(caller.email || '').toLowerCase()))
    );

    if (isAdmin || isOwner) {
      return res.json({ ...found, isOwner });
    }

    return res.json(toPublicTrackedOrder(found));
  },

  async getAllOrders(req, res) {
    const { status, paymentStatus, search, dateFrom, dateTo } = req.query || {};
    return res.json(
      await OrderModel.adminQuery({
        status,
        paymentStatus,
        search,
        dateFrom,
        dateTo,
      })
    );
  },

  async getAdminOrderDetail(req, res) {
    const ref = String(req.params.id || '').trim();
    const found = /^\d+$/.test(ref)
      ? await OrderModel.findById(Number(ref))
      : await OrderModel.findByOrderNumber(ref);
    if (!found) return res.status(404).json({ error: 'Order not found' });
    return res.json(found);
  },

  async updateOrderStatus(req, res) {
    const { status, paymentStatus } = req.body || {};
    if (status && !ALLOWED_ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ error: `Invalid order status: ${status}` });
    }
    if (paymentStatus && !ALLOWED_PAYMENT_STATUSES.includes(paymentStatus)) {
      return res.status(400).json({ error: `Invalid payment status: ${paymentStatus}` });
    }

    try {
      const updated = await OrderModel.updateStatusAndPayment(
        req.params.id,
        req.body || {},
        req.user
      );
      if (!updated) return res.status(404).json({ error: 'Order not found' });
      return res.json(updated);
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message || 'Failed to update order' });
    }
  },
};
