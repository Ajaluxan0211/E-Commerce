import bcrypt from 'bcryptjs';
import { UserModel } from '../models/User.js';
import { signToken } from '../middleware/authMiddleware.js';

export const authController = {
  login(req, res) {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const row = UserModel.findByEmailWithHash(email);
    if (!row || !bcrypt.compareSync(String(password), row.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    if (row.active === 0) {
      return res.status(403).json({ error: 'This account has been suspended by an administrator' });
    }

    const safeUser = UserModel.findById(row.id);
    return res.json({
      token: signToken(safeUser),
      user: safeUser,
    });
  },

  adminLogin(req, res) {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Admin email and password are required' });
    }

    const row = UserModel.findByEmailWithHash(email);
    if (!row || !bcrypt.compareSync(String(password), row.password_hash)) {
      return res.status(401).json({ error: 'Invalid administrator credentials' });
    }
    if (row.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied: Admin authorization required' });
    }

    const safeUser = UserModel.findById(row.id);
    return res.json({
      token: signToken(safeUser),
      user: safeUser,
    });
  },

  register(req, res) {
    const { name, email, password, phone = '' } = req.body || {};
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const existing = UserModel.findByEmailWithHash(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const user = UserModel.create({ name, email, password, role: 'customer', phone });
    return res.status(201).json({
      token: signToken(user),
      user,
    });
  },

  getMe(req, res) {
    const user = UserModel.findById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.json({ user });
  },

  updateProfile(req, res) {
    const { name, phone, address, city, newPassword } = req.body || {};
    if (newPassword && String(newPassword).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }
    const updated = UserModel.updateProfile(req.user.id, {
      name,
      phone,
      address,
      city,
      newPassword,
    });
    if (!updated) return res.status(404).json({ error: 'User not found' });
    return res.json({ user: updated });
  },
};
