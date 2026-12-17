import { Router } from 'express';
import { orderController } from '../controllers/orderController.js';
import { optionalAuth, requireAuth, requireAdmin } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/', optionalAuth, orderController.createOrder);
router.get('/my', requireAuth, orderController.getMyOrders);
router.get('/track/:orderNumber', orderController.trackOrder);
router.get('/', requireAdmin, orderController.getAllOrders);
router.patch('/:id/status', requireAdmin, orderController.updateOrderStatus);

export default router;
