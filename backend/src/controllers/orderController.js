import {
  OrderModel,
  ALLOWED_ORDER_STATUSES,
  ALLOWED_PAYMENT_STATUSES,
} from '../models/Order.js';

export const orderController = {
  createOrder(req, res) {
    const { items = [], promoCode = null, customer = {}, payment = {} } = req.body || {};

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Cart items are required to place an order' });
    }
    if (!customer.fullName || !customer.email || !customer.address || !customer.city) {
      return res.status(400).json({ error: 'Complete shipping details are required' });
    }

    try {
      const created = OrderModel.create({
        userId: req.user?.id || null,
        items,
        promoCode,
        customer,
        payment,
      });
      return res.status(201).json(created);
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Failed to place order' });
    }
  },

  getMyOrders(req, res) {
    const list = OrderModel.findByUser(req.user.id, req.user.email);
    return res.json(list);
  },

  trackOrder(req, res) {
    const found = OrderModel.findByOrderNumber(req.params.orderNumber);
    if (!found) {
      return res.status(404).json({ error: `Order ${req.params.orderNumber} not found` });
    }
    return res.json(found);
  },

  getAllOrders(req, res) {
    const { status } = req.query;
    return res.json(OrderModel.findAll(status));
  },

  updateOrderStatus(req, res) {
    const { status, paymentStatus } = req.body || {};
    if (status && !ALLOWED_ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ error: `Invalid order status: ${status}` });
    }
    if (paymentStatus && !ALLOWED_PAYMENT_STATUSES.includes(paymentStatus)) {
      return res.status(400).json({ error: `Invalid payment status: ${paymentStatus}` });
    }

    try {
      const updated = OrderModel.updateStatusAndPayment(req.params.id, req.body || {});
      if (!updated) return res.status(404).json({ error: 'Order not found' });
      return res.json(updated);
    } catch (err) {
      return res.status(500).json({ error: err.message || 'Failed to update order' });
    }
  },
};
