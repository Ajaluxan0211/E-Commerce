import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { authController } from '../controllers/authController.js';
import {
  requireAuth,
  createEndpointRateLimiter,
} from '../middleware/authMiddleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const ALLOWED_AVATAR_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const avatarStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = (path.extname(file.originalname || '.png') || '.png').toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.png';
    cb(null, `avatar-${req.user?.id || 'u'}-${Date.now()}${safeExt}`);
  },
});

const avatarUpload = multer({
  storage: avatarStorage,
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_AVATAR_MIMES.has(file.mimetype)) {
      const err = new Error('Only JPG, PNG, WEBP, or GIF images are allowed');
      err.status = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

const router = Router();

const registerLimiter = createEndpointRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  label: 'auth-register',
});

const passwordResetLimiter = createEndpointRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 12,
  label: 'auth-password-reset',
});

// Authentication & Password Recovery
router.post('/login', authController.login);
router.post('/admin/login', authController.adminLogin);
router.post('/register', registerLimiter, authController.register);
router.post('/logout', authController.logout);

router.post('/forgot-password', passwordResetLimiter, authController.forgotPassword);
router.post('/verify-reset-token', passwordResetLimiter, authController.verifyResetToken);
router.post('/reset-password', passwordResetLimiter, authController.resetPassword);

// Authenticated Customer Profile & Avatar
router.get('/me', requireAuth, authController.getMe);
router.put('/profile', requireAuth, authController.updateProfile);
router.post('/profile/avatar', requireAuth, avatarUpload.single('avatar'), authController.uploadAvatar);
router.delete('/profile/avatar', requireAuth, authController.removeAvatar);
router.post('/change-password', requireAuth, authController.changePassword);

// Authenticated Customer Cart Sync
router.get('/cart', requireAuth, authController.getCart);
router.put('/cart', requireAuth, authController.syncCart);

// Authenticated Customer Saved Addresses
router.get('/addresses', requireAuth, authController.getAddresses);
router.post('/addresses', requireAuth, authController.createAddress);
router.put('/addresses/:id', requireAuth, authController.updateAddress);
router.patch('/addresses/:id/default', requireAuth, authController.setDefaultAddress);
router.delete('/addresses/:id', requireAuth, authController.deleteAddress);

// Authenticated Customer Wishlist Sync
router.get('/wishlist', requireAuth, authController.getWishlist);
router.post('/wishlist', requireAuth, authController.addWishlistItem);
router.put('/wishlist', requireAuth, authController.syncWishlist);
router.delete('/wishlist/:productId', requireAuth, authController.removeWishlistItem);

export default router;
