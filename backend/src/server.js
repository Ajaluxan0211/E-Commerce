import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import db, {
  initializeDatabase,
  checkpointAndCloseDatabase,
  getDatabaseEngineLabel,
} from './config/database.js';
import authRoutes from './routes/authRoutes.js';
import productRoutes from './routes/productRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import { productController } from './controllers/productController.js';
import { adminController } from './controllers/adminController.js';
import { createEndpointRateLimiter } from './middleware/authMiddleware.js';
import { UPLOADS_DIR, isCloudinaryConfigured } from './utils/imageUpload.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

await initializeDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || '0.0.0.0';
const isProd = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');
if (process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}

// Baseline HTTP security headers (+ HSTS in production over HTTPS)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=()'
  );
  if (isProd) {
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains'
    );
  }
  next();
});

// Defense-in-depth: never allow requests targeting SQLite database/journal or .env filenames
const SENSITIVE_FILE_PATH_RE =
  /(?:^|\/)(?:\.env(?:\.[^/]*)?|[^/]*\.(?:db|sqlite|sqlite3|db-wal|db-shm|db-journal))$/i;
app.use((req, res, next) => {
  if (SENSITIVE_FILE_PATH_RE.test(req.path || '')) {
    return res.status(404).json({ error: 'Not found' });
  }
  return next();
});

// Explicit CORS origin allowlist (never reflect arbitrary cross-site origins with credentials)
const configuredOrigins = (process.env.FRONTEND_ORIGIN || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

const allowedOrigins = new Set([
  ...configuredOrigins,
  ...(!isProd
    ? [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:4173',
        'http://127.0.0.1:4173',
      ]
    : []),
]);

app.use(
  cors({
    origin(origin, cb) {
      // Allow same-origin / server-to-server requests without an Origin header
      if (!origin) return cb(null, true);
      const normalized = origin.trim().replace(/\/$/, '');
      if (allowedOrigins.has(normalized)) {
        return cb(null, true);
      }
      const corsErr = new Error('Cross-origin request blocked by CORS policy');
      corsErr.status = 403;
      return cb(corsErr);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

// Static uploaded product & avatar images from persistent UPLOADS_DIR with strict CSP sandbox headers
app.use(
  '/uploads',
  express.static(UPLOADS_DIR, {
    maxAge: isProd ? '7d' : 0,
    setHeaders(res) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox"
      );
    },
  })
);
app.use('/uploads', (_req, res) => {
  res.status(404).json({ error: 'Uploaded image not found' });
});

// Database-verified health check for container orchestrators & load balancers
app.get('/api/health', async (_req, res) => {
  try {
    const probe = await db.get('SELECT 1 AS ok');
    if (!probe || Number(probe.ok) !== 1) {
      throw new Error('Database readiness probe failed');
    }
    return res.json({
      status: 'ok',
      service: 'aurexa-ecommerce-backend',
      environment: isProd ? 'production' : 'development',
      architecture: 'MVC (config, models, controllers, routes)',
      database: getDatabaseEngineLabel(),
      uploadsStorage: isCloudinaryConfigured() ? 'cloudinary' : 'local',
      demoMode: true,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  } catch {
    return res.status(503).json({
      status: 'degraded',
      service: 'aurexa-ecommerce-backend',
      database: 'unavailable',
      timestamp: new Date().toISOString(),
    });
  }
});

// Core MVC Route Mounts
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);

const promoValidateLimiter = createEndpointRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 45,
  label: 'promo-validate',
});
const publicSubmissionLimiter = createEndpointRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  label: 'public-submissions',
});

// Public Storefront Endpoints (Categories, Promos, Settings, Support, Newsletter)
app.get('/api/categories', productController.getCategories);
app.get('/api/settings', adminController.getSettings);
app.get('/api/promos/public', adminController.getPublicPromos);
app.post('/api/promos/validate', promoValidateLimiter, adminController.validatePromo);
app.post('/api/support', publicSubmissionLimiter, adminController.submitSupportTicket);
app.post('/api/newsletter', publicSubmissionLimiter, adminController.subscribeNewsletter);

// Unknown /api/* route JSON 404 handler
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// Unified Production Frontend Serving (Customer Storefront + /admin SPA on same domain)
const frontendDistDir = process.env.FRONTEND_DIST_DIR
  ? path.resolve(process.env.FRONTEND_DIST_DIR)
  : path.resolve(__dirname, '../../frontend/dist');
const frontendIndexHtml = path.join(frontendDistDir, 'index.html');
const shouldServeFrontend =
  (process.env.SERVE_FRONTEND === 'true' ||
    (isProd && process.env.SERVE_FRONTEND !== 'false')) &&
  fs.existsSync(frontendIndexHtml);

if (shouldServeFrontend) {
  app.use(
    express.static(frontendDistDir, {
      index: false,
      setHeaders(res, filePath) {
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=3600');
        }
      },
    })
  );

  const STATIC_ASSET_EXT_RE =
    /\.(?:js|mjs|css|map|json|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot|txt|xml)$/i;

  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    if (STATIC_ASSET_EXT_RE.test(req.path)) {
      return res.status(404).send('Static asset not found');
    }
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(frontendIndexHtml);
  });
}

// Central error handler (normalizes Multer, JSON parse, CORS, and masks 500 internals in production)
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Uploaded image exceeds the maximum allowed file size' });
    }
    return res.status(400).json({ error: err.message || 'Invalid file upload request' });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Malformed JSON request body' });
  }

  const status = Number(err.status) || 500;
  if (status >= 500) {
    console.error('[Backend Error]:', err);
  }

  const clientMessage =
    status >= 500 && isProd
      ? 'Internal Server Error'
      : err.message || 'Internal Server Error';

  return res.status(status).json({
    error: clientMessage,
  });
});

const server = app.listen(PORT, HOST, () => {
  console.log(
    `AUREXA MVC Backend & SQLite DB listening on http://${HOST}:${PORT}${
      shouldServeFrontend ? ' (serving unified frontend SPA)' : ''
    }`
  );
});

function handleGracefulShutdown(signal) {
  console.log(`[AUREXA] Received ${signal} — closing HTTP server and database client...`);
  const forceExitTimer = setTimeout(async () => {
    await checkpointAndCloseDatabase();
    process.exit(0);
  }, 5000);
  forceExitTimer.unref?.();

  server.close(async () => {
    await checkpointAndCloseDatabase();
    process.exit(0);
  });
}

process.on('SIGTERM', () => handleGracefulShutdown('SIGTERM'));
process.on('SIGINT', () => handleGracefulShutdown('SIGINT'));
