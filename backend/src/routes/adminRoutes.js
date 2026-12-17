import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { adminController } from '../controllers/adminController.js';
import { productController } from '../controllers/productController.js';
import { requireAdmin } from '../middleware/authMiddleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.png') || '.png';
    cb(null, `product-${Date.now()}-${Math.round(Math.random() * 1e4)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
});

const router = Router();

// Admin Dashboard Analytics & Reports
router.get('/stats', requireAdmin, adminController.getDashboardStats);
router.get('/reports', requireAdmin, adminController.getReports);

// Admin Customer Accounts
router.get('/users', requireAdmin, adminController.getUsers);
router.patch('/users/:id', requireAdmin, adminController.updateUser);
router.delete('/users/:id', requireAdmin, adminController.deleteUser);

// Admin Categories CRUD
router.get('/categories', productController.getCategories);
router.post('/categories', requireAdmin, productController.createCategory);
router.put('/categories/:id', requireAdmin, productController.updateCategory);
router.delete('/categories/:id', requireAdmin, productController.deleteCategory);

// Admin Settings & Image Upload
router.get('/settings', adminController.getSettings);
router.put('/settings', requireAdmin, adminController.updateSettings);
router.post('/upload', requireAdmin, upload.single('image'), adminController.uploadImage);

// Admin Promo Codes & Support Tickets
router.get('/promos', requireAdmin, adminController.getAllPromos);
router.post('/promos', requireAdmin, adminController.createPromo);
router.patch('/promos/:id', requireAdmin, adminController.togglePromo);
router.delete('/promos/:id', requireAdmin, adminController.deletePromo);

router.get('/tickets', requireAdmin, adminController.getTickets);
router.patch('/tickets/:id', requireAdmin, adminController.replyTicket);

export default router;
