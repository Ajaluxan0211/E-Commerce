import { Router } from 'express';
import { productController } from '../controllers/productController.js';
import { requireAdmin } from '../middleware/authMiddleware.js';

const router = Router();

// Products
router.get('/', productController.getProducts);
router.post('/validate-cart', productController.validateCart);
router.get('/:id/reviews', productController.getProductReviews);
router.post('/:id/reviews', productController.addProductReview);
router.get('/:id', productController.getProductById);
router.post('/', requireAdmin, productController.createProduct);
router.put('/:id', requireAdmin, productController.updateProduct);
router.delete('/:id', requireAdmin, productController.deleteProduct);

export default router;
