import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeDatabase } from './config/database.js';
import authRoutes from './routes/authRoutes.js';
import productRoutes from './routes/productRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import { productController } from './controllers/productController.js';
import { adminController } from './controllers/adminController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

initializeDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));

// Static uploaded product images
app.use('/uploads', express.static(path.resolve(__dirname, '../uploads')));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'aurexa-ecommerce-backend',
    architecture: 'MVC (config, models, controllers, routes)',
    database: 'sqlite (node:sqlite WAL)',
    timestamp: new Date().toISOString(),
  });
});

// Core MVC Route Mounts
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);

// Public Storefront Endpoints (Categories, Promos, Settings, Support, Newsletter)
app.get('/api/categories', productController.getCategories);
app.get('/api/settings', adminController.getSettings);
app.get('/api/promos/public', adminController.getPublicPromos);
app.post('/api/promos/validate', adminController.validatePromo);
app.post('/api/support', adminController.submitSupportTicket);
app.post('/api/newsletter', adminController.subscribeNewsletter);

// Central error handler
app.use((err, _req, res, _next) => {
  console.error('[Backend Error]:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error',
  });
});

app.listen(PORT, () => {
  console.log(`AUREXA MVC Backend & SQLite DB listening on http://localhost:${PORT}`);
});
