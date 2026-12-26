import { Router } from 'express';
import { productController } from '../controllers/productController.js';
import { requireAdmin, createEndpointRateLimiter } from '../middleware/authMiddleware.js';

const router = Router();

const reviewLimiter = createEndpointRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  label: 'product-reviews',
});

// Products
router.get('/', productController.getProducts);
router.post('/validate-cart', productController.validateCart);
router.get('/:id/reviews', productController.getProductReviews);
router.post('/:id/reviews', reviewLimiter, productController.addProductReview);
router.get('/:id', productController.getProductById);
router.post('/', requireAdmin, productController.createProduct);
router.put('/:id', requireAdmin, productController.updateProduct);
router.delete('/:id', requireAdmin, productController.deleteProduct);

export default router;
