import { Router } from 'express';
import { authController } from '../controllers/authController.js';
import {
  requireAuth,
  createEndpointRateLimiter,
} from '../middleware/authMiddleware.js';
import {
  createSafeImageUpload,
  verifyUploadedImageMagic,
} from '../utils/imageUpload.js';

const avatarUpload = createSafeImageUpload({
  prefix: 'avatar',
  maxFileSizeBytes: 3 * 1024 * 1024,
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
router.post(
  '/profile/avatar',
  requireAuth,
  avatarUpload.single('avatar'),
  verifyUploadedImageMagic,
  authController.uploadAvatar
);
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
