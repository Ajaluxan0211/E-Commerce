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

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = (path.extname(file.originalname || '.png') || '.png').toLowerCase();
    cb(null, `product-${Date.now()}-${Math.round(Math.random() * 1e4)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      const err = new Error('Only image files (JPG, PNG, WEBP, GIF, SVG) are allowed');
      err.status = 400;
      return cb(err);
    }
    return cb(null, true);
  },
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
router.post('/upload', upload.single('image'), adminController.uploadImage);

// Admin Coupons & Promotions
router.get('/promos', adminController.getAllPromos);
router.post('/promos', adminController.createPromo);
router.put('/promos/:id', adminController.updatePromo);
router.patch('/promos/:id', adminController.togglePromo);
router.delete('/promos/:id', adminController.deletePromo);

// Admin Support Tickets
router.get('/tickets', adminController.getTickets);
router.patch('/tickets/:id', adminController.replyTicket);

export default router;
