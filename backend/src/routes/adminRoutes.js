import { Router } from 'express';
import { adminController } from '../controllers/adminController.js';
import { productController } from '../controllers/productController.js';
import { requireAdmin } from '../middleware/authMiddleware.js';
import {
  createSafeImageUpload,
  verifyUploadedImageMagic,
} from '../utils/imageUpload.js';

// 4 MB cap leaves safe multipart headroom beneath Vercel Functions' 4.5 MB request body limit
const upload = createSafeImageUpload({
  prefix: 'product',
  maxFileSizeBytes: 4 * 1024 * 1024,
});

const router = Router();

// Enforce server-side administrator authentication & DB role authorization across EVERY /api/admin/* route
router.use(requireAdmin);

// Admin Dashboard Analytics & Reports
router.get('/stats', adminController.getDashboardStats);
router.get('/reports', adminController.getReports);

// Admin Products & Inventory Management
router.get('/products', productController.getAdminProducts);
router.get('/inventory', adminController.getInventory);
router.post('/inventory/adjust', adminController.adjustInventory);

// Admin Customer Accounts
router.get('/users', adminController.getUsers);
router.get('/users/:id', adminController.getUserDetail);
router.patch('/users/:id', adminController.updateUser);
router.delete('/users/:id', adminController.deleteUser);

// Admin Categories CRUD
router.get('/categories', productController.getAdminCategories);
router.post('/categories', productController.createCategory);
router.put('/categories/:id', productController.updateCategory);
router.delete('/categories/:id', productController.deleteCategory);

// Admin Settings & Image Upload
router.get('/settings', adminController.getSettings);
router.put('/settings', adminController.updateSettings);
router.post('/upload', upload.single('image'), verifyUploadedImageMagic, adminController.uploadImage);

// Admin Coupons & Promotions
router.get('/promos', adminController.getAllPromos);
router.post('/promos', adminController.createPromo);
router.put('/promos/:id', adminController.updatePromo);
router.patch('/promos/:id', adminController.togglePromo);
router.delete('/promos/:id', adminController.deletePromo);

// Admin Support Tickets
router.get('/tickets', adminController.getTickets);
router.patch('/tickets/:id', adminController.replyTicket);

// Admin Customer Product Reviews Moderation
router.get('/reviews', adminController.getAdminReviews);
router.delete('/reviews/:id', adminController.deleteAdminReview);

export default router;
