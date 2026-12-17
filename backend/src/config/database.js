import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { INITIAL_CATEGORIES, INITIAL_PRODUCTS } from './seedData.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.resolve(__dirname, '../../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'aurexa.db');
const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer',
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      icon TEXT NOT NULL DEFAULT 'Tag',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      brand TEXT NOT NULL,
      badge TEXT NOT NULL DEFAULT 'New',
      badge_color TEXT NOT NULL DEFAULT 'bg-cyan-500/90 text-slate-950',
      rating REAL NOT NULL DEFAULT 4.8,
      reviews INTEGER NOT NULL DEFAULT 0,
      price REAL NOT NULL,
      original_price REAL NOT NULL,
      stock INTEGER NOT NULL DEFAULT 20,
      in_stock INTEGER NOT NULL DEFAULT 1,
      featured_score INTEGER NOT NULL DEFAULT 85,
      description TEXT NOT NULL,
      image TEXT NOT NULL,
      specs_json TEXT NOT NULL DEFAULT '[]',
      colors_json TEXT NOT NULL DEFAULT '["#17191f"]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      customer_phone TEXT NOT NULL DEFAULT '',
      shipping_address TEXT NOT NULL,
      shipping_city TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'Credit / Debit Card',
      payment_status TEXT NOT NULL DEFAULT 'paid',
      subtotal REAL NOT NULL,
      discount REAL NOT NULL DEFAULT 0,
      promo_code TEXT DEFAULT NULL,
      shipping_cost REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_verification',
      is_verified INTEGER NOT NULL DEFAULT 0,
      verified_at TEXT DEFAULT NULL,
      tracking_number TEXT NOT NULL DEFAULT '',
      delivery_notes TEXT NOT NULL DEFAULT '',
      estimated_delivery TEXT NOT NULL DEFAULT '3–5 Business Days',
      delivered_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      product_image TEXT NOT NULL,
      selected_color TEXT NOT NULL DEFAULT '#17191f',
      unit_price REAL NOT NULL,
      quantity INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_id TEXT NOT NULL UNIQUE,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      method TEXT NOT NULL,
      amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'paid',
      card_last4 TEXT NOT NULL DEFAULT '',
      paid_at TEXT DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS promo_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      discount_percent INTEGER NOT NULL,
      min_order REAL NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      usage_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_number TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      admin_reply TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL DEFAULT 5,
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Idempotent schema migrations for pre-existing aurexa.db instances
  const userCols = db
    .prepare("PRAGMA table_info('users')")
    .all()
    .map((c) => c.name);
  if (!userCols.includes('phone')) {
    db.exec("ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''");
  }
  if (!userCols.includes('address')) {
    db.exec("ALTER TABLE users ADD COLUMN address TEXT NOT NULL DEFAULT ''");
  }
  if (!userCols.includes('city')) {
    db.exec("ALTER TABLE users ADD COLUMN city TEXT NOT NULL DEFAULT ''");
  }
  if (!userCols.includes('active')) {
    db.exec('ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1');
  }

  const orderCols = db
    .prepare("PRAGMA table_info('orders')")
    .all()
    .map((c) => c.name);
  if (!orderCols.includes('payment_status')) {
    db.exec("ALTER TABLE orders ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'paid'");
  }

  // Backfill payment rows for any pre-existing orders without a payment record
  const orphanOrders = db
    .prepare(
      'SELECT id, payment_method, payment_status, total FROM orders WHERE id NOT IN (SELECT order_id FROM payments)'
    )
    .all();
  if (orphanOrders.length > 0) {
    const insPay = db.prepare(
      'INSERT INTO payments (transaction_id, order_id, method, amount, status, card_last4) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const oo of orphanOrders) {
      insPay.run(
        `TXN-${9800000 + oo.id}`,
        oo.id,
        oo.payment_method || 'Credit / Debit Card',
        oo.total,
        oo.payment_status || 'paid',
        '4242'
      );
    }
  }

  // Seed Users
  const userCount = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (userCount === 0) {
    const adminHash = bcrypt.hashSync('Admin@123', 10);
    const customerHash = bcrypt.hashSync('Customer@123', 10);

    const insertUser = db.prepare(
      'INSERT INTO users (name, email, password_hash, role, phone, address, city, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
    );
    insertUser.run(
      'Aurexa Super Admin',
      'admin@aurexa.com',
      adminHash,
      'admin',
      '+1 (555) 900-1000',
      '100 Aurexa HQ Plaza',
      'San Francisco, CA'
    );
    insertUser.run(
      'Elena Vance',
      'demo@aurexa.com',
      customerHash,
      'customer',
      '+1 (555) 234-8910',
      '742 Evergreen Audio Blvd, Suite 4B',
      'San Francisco, CA 94107'
    );
    insertUser.run(
      'Marcus Chen',
      'marcus.chen@esports.io',
      customerHash,
      'customer',
      '+1 (555) 872-3311',
      '1900 Cyber Arena Way',
      'Austin, TX 78701'
    );
    insertUser.run(
      'Sofia Alverez',
      'sofia@studioalverez.com',
      customerHash,
      'customer',
      '+1 (555) 604-7721',
      '88 Mercer Loft 3C',
      'New York, NY 10012'
    );
  }

  // Seed Categories (ensure all 7 multi-category departments exist even on migrated DBs)
  const insertCat = db.prepare(
    'INSERT OR IGNORE INTO categories (name, slug, description, icon) VALUES (?, ?, ?, ?)'
  );
  for (const c of INITIAL_CATEGORIES) {
    insertCat.run(c.name, c.slug, c.description, c.icon);
  }

  // Seed Products & ensure Photography / Accessories items exist on migrated DBs
  const prodCount = db.prepare('SELECT COUNT(*) AS cnt FROM products').get().cnt;
  if (prodCount === 0) {
    const insertProduct = db.prepare(`
      INSERT INTO products (
        name, category, brand, badge, badge_color, rating, reviews,
        price, original_price, stock, in_stock, featured_score,
        description, image, specs_json, colors_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const p of INITIAL_PRODUCTS) {
      insertProduct.run(
        p.name,
        p.category,
        p.brand,
        p.badge,
        p.badgeColor,
        p.rating,
        p.reviews,
        p.price,
        p.originalPrice,
        p.stock,
        p.stock > 0 ? 1 : 0,
        p.featuredScore,
        p.description,
        p.image,
        JSON.stringify(p.specs || []),
        JSON.stringify(p.colors || ['#17191f'])
      );
    }
  } else {
    // Idempotently upgrade Professional Camera to Photography & insert new Photography/Accessories SKUs if missing
    db.prepare(
      "UPDATE products SET category = 'Photography' WHERE name = 'Professional Camera' AND category = 'Electronics'"
    ).run();

    const checkByName = db.prepare('SELECT id FROM products WHERE name = ?');
    const insertExtra = db.prepare(`
      INSERT INTO products (
        name, category, brand, badge, badge_color, rating, reviews,
        price, original_price, stock, in_stock, featured_score,
        description, image, specs_json, colors_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const p of INITIAL_PRODUCTS) {
      if (!checkByName.get(p.name)) {
        insertExtra.run(
          p.name,
          p.category,
          p.brand,
          p.badge,
          p.badgeColor,
          p.rating,
          p.reviews,
          p.price,
          p.originalPrice,
          p.stock,
          p.stock > 0 ? 1 : 0,
          p.featuredScore,
          p.description,
          p.image,
          JSON.stringify(p.specs || []),
          JSON.stringify(p.colors || ['#17191f'])
        );
      }
    }
  }

  // Seed Promo Codes
  const promoCount = db.prepare('SELECT COUNT(*) AS cnt FROM promo_codes').get().cnt;
  if (promoCount === 0) {
    const insertPromo = db.prepare(
      'INSERT INTO promo_codes (code, discount_percent, min_order, active, usage_count) VALUES (?, ?, ?, 1, ?)'
    );
    insertPromo.run('AUREXA10', 10, 0, 14);
    insertPromo.run('WELCOME20', 20, 100, 8);
    insertPromo.run('VIP30', 30, 300, 3);
  }

  // Seed Orders & Payments
  const orderCount = db.prepare('SELECT COUNT(*) AS cnt FROM orders').get().cnt;
  if (orderCount === 0) {
    const insertOrder = db.prepare(`
      INSERT INTO orders (
        order_number, user_id, customer_name, customer_email, customer_phone,
        shipping_address, shipping_city, payment_method, payment_status,
        subtotal, discount, promo_code, shipping_cost, total,
        status, is_verified, verified_at, tracking_number, delivery_notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertItem = db.prepare(`
      INSERT INTO order_items (
        order_id, product_id, product_name, product_image, selected_color, unit_price, quantity
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const insertPayment = db.prepare(`
      INSERT INTO payments (transaction_id, order_id, method, amount, status, card_last4)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const o1 = insertOrder.run(
      'AUX-842190',
      2,
      'Elena Vance',
      'demo@aurexa.com',
      '+1 (555) 234-8910',
      '742 Evergreen Audio Blvd, Suite 4B',
      'San Francisco, CA 94107',
      'Credit / Debit Card',
      'paid',
      249.0,
      24.9,
      'AUREXA10',
      0,
      224.1,
      'pending_verification',
      0,
      null,
      '',
      'Awaiting admin payment & stock verification'
    );
    insertItem.run(
      o1.lastInsertRowid,
      7,
      'Aurexa Pro LED Headphones',
      '/images/hero-obsidian.jpg',
      '#17191f',
      249.0,
      1
    );
    insertPayment.run('TXN-9811204', o1.lastInsertRowid, 'Credit / Debit Card', 224.1, 'paid', '4242');

    const o2 = insertOrder.run(
      'AUX-841905',
      3,
      'Marcus Chen',
      'marcus.chen@esports.io',
      '+1 (555) 872-3311',
      '1900 Cyber Arena Way',
      'Austin, TX 78701',
      'Digital Wallet',
      'paid',
      428.0,
      0,
      null,
      0,
      428.0,
      'out_for_delivery',
      1,
      new Date(Date.now() - 86400000).toISOString(),
      'FDX-992817441US',
      'Courier out for delivery — signature requested'
    );
    insertItem.run(
      o2.lastInsertRowid,
      2,
      'Premium Smart Watch',
      '/images/smartwatch.jpg',
      '#f8fafc',
      299.0,
      1
    );
    insertItem.run(
      o2.lastInsertRowid,
      10,
      'AeroPulse Wireless Earbuds',
      '/images/earbuds.jpg',
      '#18181b',
      129.0,
      1
    );
    insertPayment.run('TXN-9809142', o2.lastInsertRowid, 'Digital Wallet', 428.0, 'paid', '');

    const o3 = insertOrder.run(
      'AUX-839412',
      4,
      'Sofia Alverez',
      'sofia@studioalverez.com',
      '+1 (555) 604-7721',
      '88 Mercer Loft 3C',
      'New York, NY 10012',
      'Credit / Debit Card',
      'paid',
      899.0,
      0,
      null,
      0,
      899.0,
      'delivered',
      1,
      new Date(Date.now() - 172800000).toISOString(),
      'UPS-1Z8849200391',
      'Delivered to front concierge desk'
    );
    insertItem.run(
      o3.lastInsertRowid,
      1,
      'Professional Camera',
      '/images/camera.jpg',
      '#1e293b',
      899.0,
      1
    );
    insertPayment.run('TXN-9794501', o3.lastInsertRowid, 'Credit / Debit Card', 899.0, 'paid', '8819');
  }

  // Seed Support Ticket
  const ticketCount = db.prepare('SELECT COUNT(*) AS cnt FROM support_tickets').get().cnt;
  if (ticketCount === 0) {
    db.prepare(
      'INSERT INTO support_tickets (ticket_number, name, email, message, status) VALUES (?, ?, ?, ?, ?)'
    ).run(
      'TKT-4091',
      'Liam Rivera',
      'liam.r@example.com',
      'Hi! Does the Aurexa Pro LED Headphone include the USB-C lossless DAC cable in the box?',
      'open'
    );
  }

  // Seed Site Settings
  const settingsCount = db.prepare('SELECT COUNT(*) AS cnt FROM site_settings').get().cnt;
  if (settingsCount === 0) {
    const insertSetting = db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?)');
    insertSetting.run('free_shipping_threshold', '150');
    insertSetting.run('store_status', 'live');
  }
}

export default db;
