import { Router } from 'express';
import { orderController } from '../controllers/orderController.js';
import {
  requireAuth,
  requireAdmin,
  createEndpointRateLimiter,
} from '../middleware/authMiddleware.js';

const router = Router();

const trackLimiter = createEndpointRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 40,
  label: 'order-tracking',
});

// Authenticated customer order placement & personal order history
router.post('/', requireAuth, orderController.createOrder);
router.get('/my', requireAuth, orderController.getMyOrders);
router.get('/my/:orderRef', requireAuth, orderController.getMyOrderDetail);

// Public order tracking by unique order reference
router.get('/track/:orderNumber', trackLimiter, orderController.trackOrder);

// Admin-only order management
router.get('/', requireAdmin, orderController.getAllOrders);
router.get('/:id', requireAdmin, orderController.getAdminOrderDetail);
router.patch('/:id/status', requireAdmin, orderController.updateOrderStatus);

export default router;
