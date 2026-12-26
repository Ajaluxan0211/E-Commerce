import { createClient } from '@libsql/client';
import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import { INITIAL_CATEGORIES, INITIAL_PRODUCTS } from './seedData.js';

// Prefer IPv4 DNS resolution so libSQL HTTPS connections to Turso avoid IPv6 connect timeouts on dual-stack ISPs
if (typeof dns.setDefaultResultOrder === 'function') {
  dns.setDefaultResultOrder('ipv4first');
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.resolve(__dirname, '../../data');
export const dbPath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(dataDir, 'aurexa.db');

const configuredTursoUrl = String(process.env.TURSO_DATABASE_URL || '').trim();
const configuredTursoToken = String(process.env.TURSO_AUTH_TOKEN || '').trim();
export const isTursoRemote = Boolean(
  configuredTursoUrl && !configuredTursoUrl.startsWith('file:')
);

if (process.env.REQUIRE_TURSO === 'true' && !isTursoRemote) {
  throw new Error(
    'FATAL: TURSO_DATABASE_URL (libsql://...) must be configured when REQUIRE_TURSO=true (Render Free ephemeral filesystem cannot host local SQLite).'
  );
}

if (isTursoRemote && !configuredTursoToken) {
  throw new Error(
    'FATAL: TURSO_AUTH_TOKEN must be set when connecting to a remote TURSO_DATABASE_URL.'
  );
}

let connectionUrl;
if (configuredTursoUrl) {
  connectionUrl = configuredTursoUrl;
} else {
  const targetDir = path.dirname(dbPath);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  connectionUrl = pathToFileURL(dbPath).href;
}

export const client = createClient({
  url: connectionUrl,
  ...(isTursoRemote ? { authToken: configuredTursoToken } : {}),
});

export function getDatabaseEngineLabel() {
  return isTursoRemote ? 'libsql (Turso Cloud)' : 'libsql (local SQLite WAL)';
}

function normalizeArg(val) {
  if (val === undefined) return null;
  if (typeof val === 'boolean') return val ? 1 : 0;
  return val;
}

function normalizeArgs(args) {
  return args.map(normalizeArg);
}

function toPlainRows(rs) {
  if (!rs || !Array.isArray(rs.rows) || rs.rows.length === 0) return [];
  const cols = rs.columns || [];
  return rs.rows.map((row) => {
    const obj = {};
    for (let i = 0; i < cols.length; i++) {
      const v = row[i];
      obj[cols[i]] = typeof v === 'bigint' ? Number(v) : v;
    }
    return obj;
  });
}

function toRunResult(rs) {
  return {
    changes: Number(rs?.rowsAffected || 0),
    lastInsertRowid:
      rs?.lastInsertRowid !== undefined && rs?.lastInsertRowid !== null
        ? Number(rs.lastInsertRowid)
        : 0,
  };
}

function wrapExecutor(executor) {
  return {
    async get(sql, ...args) {
      const rs = await executor.execute({ sql, args: normalizeArgs(args) });
      const rows = toPlainRows(rs);
      return rows[0];
    },
    async all(sql, ...args) {
      const rs = await executor.execute({ sql, args: normalizeArgs(args) });
      return toPlainRows(rs);
    },
    async run(sql, ...args) {
      const rs = await executor.execute({ sql, args: normalizeArgs(args) });
      return toRunResult(rs);
    },
  };
}

const rootExecutor = wrapExecutor(client);

const db = {
  ...rootExecutor,
  async exec(sql) {
    return client.executeMultiple(sql);
  },
  async transaction(fn) {
    const rawTx = await client.transaction('write');
    try {
      await rawTx.execute('PRAGMA foreign_keys = ON;');
      const tx = wrapExecutor(rawTx);
      const result = await fn(tx);
      await rawTx.commit();
      return result;
    } catch (err) {
      try {
        await rawTx.rollback();
      } catch {
        // ignore rollback error if already aborted
      }
      throw err;
    } finally {
      try {
        rawTx.close();
      } catch {
        // ignore
      }
    }
  },
};

export async function initializeDatabase({ forceFull = false } = {}) {
  if (!isTursoRemote) {
    await client.execute('PRAGMA journal_mode = WAL;');
    await client.execute('PRAGMA synchronous = NORMAL;');
    await client.execute('PRAGMA busy_timeout = 5000;');
  }
  await client.execute('PRAGMA foreign_keys = ON;');

  // Fast-path for already-migrated remote Turso databases on serverless cold starts
  if (!forceFull && (isTursoRemote || process.env.VERCEL === '1')) {
    try {
      const marker = await db.get(
        "SELECT value FROM site_settings WHERE key = 'catalog_v2_seeded'"
      );
      if (marker?.value === '1') {
        return;
      }
    } catch {
      // Table does not exist yet — fall through to full idempotent initialization
    }
  }

  await db.exec(`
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

    CREATE TABLE IF NOT EXISTS user_carts (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      cart_json TEXT NOT NULL DEFAULT '[]',
      saved_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_password_reset_hash ON password_reset_tokens(token_hash);

    CREATE TABLE IF NOT EXISTS user_addresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      label TEXT NOT NULL DEFAULT 'Home',
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address_line1 TEXT NOT NULL,
      address_line2 TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL,
      district TEXT NOT NULL,
      postal_code TEXT NOT NULL,
      country TEXT NOT NULL DEFAULT 'United States',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_user_addresses_user ON user_addresses(user_id);

    CREATE TABLE IF NOT EXISTS user_wishlists (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL,
      product_snapshot_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS order_status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      from_status TEXT DEFAULT NULL,
      to_status TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      actor_id INTEGER DEFAULT NULL,
      actor_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_order_history_order ON order_status_history(order_id);

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      sku TEXT NOT NULL DEFAULT '',
      previous_stock INTEGER NOT NULL,
      change_qty INTEGER NOT NULL,
      new_stock INTEGER NOT NULL,
      reason TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      admin_id INTEGER DEFAULT NULL,
      admin_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements(product_id);
  `);

  // Idempotent schema migrations for pre-existing databases
  const userCols = (await db.all("PRAGMA table_info('users')")).map((c) => c.name);
  if (!userCols.includes('phone')) {
    await db.exec("ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''");
  }
  if (!userCols.includes('address')) {
    await db.exec("ALTER TABLE users ADD COLUMN address TEXT NOT NULL DEFAULT ''");
  }
  if (!userCols.includes('city')) {
    await db.exec("ALTER TABLE users ADD COLUMN city TEXT NOT NULL DEFAULT ''");
  }
  if (!userCols.includes('active')) {
    await db.exec('ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1');
  }
  if (!userCols.includes('token_version')) {
    await db.exec('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0');
  }
  if (!userCols.includes('avatar_url')) {
    await db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''");
  }

  const orderCols = (await db.all("PRAGMA table_info('orders')")).map((c) => c.name);
  if (!orderCols.includes('payment_status')) {
    await db.exec("ALTER TABLE orders ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'paid'");
  }
  if (!orderCols.includes('tax_amount')) {
    await db.exec('ALTER TABLE orders ADD COLUMN tax_amount REAL NOT NULL DEFAULT 0');
  }
  if (!orderCols.includes('address_line2')) {
    await db.exec("ALTER TABLE orders ADD COLUMN address_line2 TEXT NOT NULL DEFAULT ''");
  }
  if (!orderCols.includes('shipping_district')) {
    await db.exec("ALTER TABLE orders ADD COLUMN shipping_district TEXT NOT NULL DEFAULT ''");
  }
  if (!orderCols.includes('postal_code')) {
    await db.exec("ALTER TABLE orders ADD COLUMN postal_code TEXT NOT NULL DEFAULT ''");
  }
  if (!orderCols.includes('shipping_country')) {
    await db.exec("ALTER TABLE orders ADD COLUMN shipping_country TEXT NOT NULL DEFAULT 'United States'");
  }
  if (!orderCols.includes('delivery_method')) {
    await db.exec("ALTER TABLE orders ADD COLUMN delivery_method TEXT NOT NULL DEFAULT 'standard'");
  }
  if (!orderCols.includes('original_subtotal')) {
    await db.exec('ALTER TABLE orders ADD COLUMN original_subtotal REAL NOT NULL DEFAULT 0');
  }
  if (!orderCols.includes('product_discount')) {
    await db.exec('ALTER TABLE orders ADD COLUMN product_discount REAL NOT NULL DEFAULT 0');
  }
  if (!orderCols.includes('idempotency_key')) {
    await db.exec('ALTER TABLE orders ADD COLUMN idempotency_key TEXT DEFAULT NULL');
  }
  await db.exec(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency ON orders(idempotency_key) WHERE idempotency_key IS NOT NULL'
  );
  if (!orderCols.includes('stock_restored')) {
    await db.exec('ALTER TABLE orders ADD COLUMN stock_restored INTEGER NOT NULL DEFAULT 0');
    await db.exec("UPDATE orders SET stock_restored = 1 WHERE status = 'cancelled'");
  }

  const productCols = (await db.all("PRAGMA table_info('products')")).map((c) => c.name);
  if (!productCols.includes('sku')) {
    await db.exec('ALTER TABLE products ADD COLUMN sku TEXT DEFAULT NULL');
  }
  await db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_products_sku ON products(sku) WHERE sku IS NOT NULL AND sku != ''"
  );
  if (!productCols.includes('images_json')) {
    await db.exec("ALTER TABLE products ADD COLUMN images_json TEXT NOT NULL DEFAULT '[]'");
  }
  if (!productCols.includes('variations_json')) {
    await db.exec("ALTER TABLE products ADD COLUMN variations_json TEXT NOT NULL DEFAULT '{}'");
  }
  if (!productCols.includes('archived')) {
    await db.exec('ALTER TABLE products ADD COLUMN archived INTEGER NOT NULL DEFAULT 0');
  }

  const categoryCols = (await db.all("PRAGMA table_info('categories')")).map((c) => c.name);
  if (!categoryCols.includes('image')) {
    await db.exec("ALTER TABLE categories ADD COLUMN image TEXT NOT NULL DEFAULT ''");
  }
  if (!categoryCols.includes('active')) {
    await db.exec('ALTER TABLE categories ADD COLUMN active INTEGER NOT NULL DEFAULT 1');
  }

  const paymentCols = (await db.all("PRAGMA table_info('payments')")).map((c) => c.name);
  if (!paymentCols.includes('verification_ref')) {
    await db.exec("ALTER TABLE payments ADD COLUMN verification_ref TEXT NOT NULL DEFAULT ''");
  }
  if (!paymentCols.includes('verified_by')) {
    await db.exec('ALTER TABLE payments ADD COLUMN verified_by INTEGER DEFAULT NULL');
  }

  const promoCols = (await db.all("PRAGMA table_info('promo_codes')")).map((c) => c.name);
  if (!promoCols.includes('discount_type')) {
    await db.exec("ALTER TABLE promo_codes ADD COLUMN discount_type TEXT NOT NULL DEFAULT 'percentage'");
  }
  if (!promoCols.includes('discount_value')) {
    await db.exec('ALTER TABLE promo_codes ADD COLUMN discount_value REAL DEFAULT NULL');
  }
  if (!promoCols.includes('max_discount')) {
    await db.exec('ALTER TABLE promo_codes ADD COLUMN max_discount REAL DEFAULT NULL');
  }
  if (!promoCols.includes('starts_at')) {
    await db.exec('ALTER TABLE promo_codes ADD COLUMN starts_at TEXT DEFAULT NULL');
  }
  if (!promoCols.includes('expires_at')) {
    await db.exec('ALTER TABLE promo_codes ADD COLUMN expires_at TEXT DEFAULT NULL');
  }
  if (!promoCols.includes('usage_limit')) {
    await db.exec('ALTER TABLE promo_codes ADD COLUMN usage_limit INTEGER DEFAULT NULL');
  }
  if (!promoCols.includes('description')) {
    await db.exec("ALTER TABLE promo_codes ADD COLUMN description TEXT NOT NULL DEFAULT ''");
  }
  await db.exec(
    'UPDATE promo_codes SET discount_value = discount_percent WHERE discount_value IS NULL'
  );

  const orderItemCols = (await db.all("PRAGMA table_info('order_items')")).map((c) => c.name);
  if (!orderItemCols.includes('selected_variations_json')) {
    await db.exec("ALTER TABLE order_items ADD COLUMN selected_variations_json TEXT NOT NULL DEFAULT '{}'");
  }

  // Idempotent Foreign-Key & Query Performance Indexes
  await db.exec(`
    CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at);
    CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
    CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON order_items(product_id);
    CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments(order_id);
    CREATE INDEX IF NOT EXISTS idx_products_category_archived ON products(category, archived);
    CREATE INDEX IF NOT EXISTS idx_product_reviews_product_id ON product_reviews(product_id);
    CREATE INDEX IF NOT EXISTS idx_password_reset_user_id ON password_reset_tokens(user_id);
  `);

  // Backfill payment rows for any pre-existing orders without a payment record
  const orphanOrders = await db.all(
    'SELECT id, payment_method, payment_status, total FROM orders WHERE id NOT IN (SELECT order_id FROM payments)'
  );
  for (const oo of orphanOrders) {
    await db.run(
      'INSERT INTO payments (transaction_id, order_id, method, amount, status, card_last4) VALUES (?, ?, ?, ?, ?, ?)',
      `TXN-${9800000 + oo.id}`,
      oo.id,
      oo.payment_method || 'Credit / Debit Card',
      oo.total,
      oo.payment_status || 'paid',
      '4242'
    );
  }

  // Seed Demo Customers on Fresh Empty DB (Never hardcode an administrator email or password)
  const userCount = Number((await db.get('SELECT COUNT(*) AS cnt FROM users'))?.cnt || 0);
  if (userCount === 0) {
    const insertUserSql =
      'INSERT INTO users (name, email, password_hash, role, phone, address, city, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)';

    const envAdminEmail = String(process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase();
    const envAdminPass = String(process.env.INITIAL_ADMIN_PASSWORD || '');
    const envAdminName = String(process.env.INITIAL_ADMIN_NAME || 'Aurexa Owner').trim();
    if (envAdminEmail && envAdminPass.length >= 8) {
      const envAdminHash = bcrypt.hashSync(envAdminPass, 10);
      await db.run(insertUserSql, envAdminName, envAdminEmail, envAdminHash, 'admin', '', '', '');
    }

    const customerHash = bcrypt.hashSync('Customer@123', 10);
    await db.run(
      insertUserSql,
      'Elena Vance',
      'demo@aurexa.com',
      customerHash,
      'customer',
      '+1 (555) 234-8910',
      '742 Evergreen Audio Blvd, Suite 4B',
      'San Francisco, CA 94107'
    );
    await db.run(
      insertUserSql,
      'Marcus Chen',
      'marcus.chen@esports.io',
      customerHash,
      'customer',
      '+1 (555) 872-3311',
      '1900 Cyber Arena Way',
      'Austin, TX 78701'
    );
    await db.run(
      insertUserSql,
      'Sofia Alverez',
      'sofia@studioalverez.com',
      customerHash,
      'customer',
      '+1 (555) 604-7721',
      '88 Mercer Loft 3C',
      'New York, NY 10012'
    );
  }

  const catalogV2Seeded = Boolean(
    await db.get("SELECT value FROM site_settings WHERE key = 'catalog_v2_seeded'")
  );

  // Seed Categories on initial setup or one-time v1->v2 migration
  const catCount = Number((await db.get('SELECT COUNT(*) AS cnt FROM categories'))?.cnt || 0);
  if (catCount === 0 || !catalogV2Seeded) {
    for (const c of INITIAL_CATEGORIES) {
      await db.run(
        'INSERT OR IGNORE INTO categories (name, slug, description, icon) VALUES (?, ?, ?, ?)',
        c.name,
        c.slug,
        c.description,
        c.icon
      );
    }
  }

  // Seed Products on empty DB or one-time v1->v2 migration
  const prodCount = Number((await db.get('SELECT COUNT(*) AS cnt FROM products'))?.cnt || 0);
  const insertProductSql = `
    INSERT INTO products (
      name, category, brand, badge, badge_color, rating, reviews,
      price, original_price, stock, in_stock, featured_score,
      description, image, specs_json, colors_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  if (prodCount === 0) {
    for (const p of INITIAL_PRODUCTS) {
      await db.run(
        insertProductSql,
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
  } else if (!catalogV2Seeded) {
    await db.run(
      "UPDATE products SET category = 'Photography' WHERE name = 'Professional Camera' AND category = 'Electronics'"
    );
    for (const p of INITIAL_PRODUCTS) {
      const exists = await db.get('SELECT id FROM products WHERE name = ?', p.name);
      if (!exists) {
        await db.run(
          insertProductSql,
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

  if (!catalogV2Seeded) {
    await db.run(
      "INSERT OR IGNORE INTO site_settings (key, value) VALUES ('catalog_v2_seeded', '1')"
    );
  }

  // Seed Promo Codes
  const promoCount = Number((await db.get('SELECT COUNT(*) AS cnt FROM promo_codes'))?.cnt || 0);
  if (promoCount === 0) {
    const insPromoSql =
      'INSERT INTO promo_codes (code, discount_type, discount_value, discount_percent, min_order, active, usage_count) VALUES (?, ?, ?, ?, ?, 1, ?)';
    await db.run(insPromoSql, 'AUREXA10', 'percentage', 10, 10, 0, 14);
    await db.run(insPromoSql, 'WELCOME20', 'percentage', 20, 20, 100, 8);
    await db.run(insPromoSql, 'VIP30', 'percentage', 30, 30, 300, 3);
  }

  // Seed Orders & Payments
  const orderCount = Number((await db.get('SELECT COUNT(*) AS cnt FROM orders'))?.cnt || 0);
  if (orderCount === 0) {
    const insertOrderSql = `
      INSERT INTO orders (
        order_number, user_id, customer_name, customer_email, customer_phone,
        shipping_address, shipping_city, payment_method, payment_status,
        subtotal, discount, promo_code, shipping_cost, total,
        status, is_verified, verified_at, tracking_number, delivery_notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const insertItemSql = `
      INSERT INTO order_items (
        order_id, product_id, product_name, product_image, selected_color, unit_price, quantity
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    const insertPaymentSql = `
      INSERT INTO payments (transaction_id, order_id, method, amount, status, card_last4)
      VALUES (?, ?, ?, ?, ?, ?)
    `;

    const demoUserId = (await db.get('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', 'demo@aurexa.com'))?.id ?? null;
    const marcusUserId = (await db.get('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', 'marcus.chen@esports.io'))?.id ?? null;
    const sofiaUserId = (await db.get('SELECT id FROM users WHERE LOWER(email) = LOWER(?)', 'sofia@studioalverez.com'))?.id ?? null;

    const o1 = await db.run(
      insertOrderSql,
      'AUX-842190',
      demoUserId,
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
    await db.run(
      insertItemSql,
      o1.lastInsertRowid,
      7,
      'Aurexa Pro LED Headphones',
      '/images/hero-obsidian.jpg',
      '#17191f',
      249.0,
      1
    );
    await db.run(insertPaymentSql, 'TXN-9811204', o1.lastInsertRowid, 'Credit / Debit Card', 224.1, 'paid', '4242');

    const o2 = await db.run(
      insertOrderSql,
      'AUX-841905',
      marcusUserId,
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
    await db.run(
      insertItemSql,
      o2.lastInsertRowid,
      2,
      'Premium Smart Watch',
      '/images/smartwatch.jpg',
      '#f8fafc',
      299.0,
      1
    );
    await db.run(
      insertItemSql,
      o2.lastInsertRowid,
      10,
      'AeroPulse Wireless Earbuds',
      '/images/earbuds.jpg',
      '#18181b',
      129.0,
      1
    );
    await db.run(insertPaymentSql, 'TXN-9809142', o2.lastInsertRowid, 'Digital Wallet', 428.0, 'paid', '');

    const o3 = await db.run(
      insertOrderSql,
      'AUX-839412',
      sofiaUserId,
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
    await db.run(
      insertItemSql,
      o3.lastInsertRowid,
      1,
      'Professional Camera',
      '/images/camera.jpg',
      '#1e293b',
      899.0,
      1
    );
    await db.run(insertPaymentSql, 'TXN-9794501', o3.lastInsertRowid, 'Credit / Debit Card', 899.0, 'paid', '8819');
  }

  // Seed Support Ticket
  const ticketCount = Number((await db.get('SELECT COUNT(*) AS cnt FROM support_tickets'))?.cnt || 0);
  if (ticketCount === 0) {
    await db.run(
      'INSERT INTO support_tickets (ticket_number, name, email, message, status) VALUES (?, ?, ?, ?, ?)',
      'TKT-4091',
      'Liam Rivera',
      'liam.r@example.com',
      'Hi! Does the Aurexa Pro LED Headphone include the USB-C lossless DAC cable in the box?',
      'open'
    );
  }

  // Backfill SKUs for any seeded or pre-existing products lacking an explicit SKU
  const missingSkuProds = await db.all(
    "SELECT id FROM products WHERE sku IS NULL OR TRIM(sku) = ''"
  );
  for (const p of missingSkuProds) {
    await db.run('UPDATE products SET sku = ? WHERE id = ?', `AUX-SKU-${String(p.id).padStart(4, '0')}`, p.id);
  }

  // Seed Site Settings
  const defaultSettings = [
    ['store_name', 'AUREXA'],
    ['support_email', 'concierge@aurexa.com'],
    ['support_phone', '+1 (800) 555-0199'],
    ['store_address', '742 Evergreen Audio Blvd, San Francisco, CA'],
    ['currency_code', 'USD'],
    ['currency_symbol', '$'],
    ['free_shipping_threshold', '150'],
    ['standard_shipping_fee', '12'],
    ['express_shipping_fee', '24'],
    ['tax_rate_percent', '0'],
    ['low_stock_threshold', '10'],
    ['order_processing_note', 'Orders verified within 2–4 business hours'],
    ['store_status', 'live'],
  ];
  for (const [k, v] of defaultSettings) {
    await db.run('INSERT OR IGNORE INTO site_settings (key, value) VALUES (?, ?)', k, v);
  }
}

let initPromise = null;
export function ensureDatabaseInitialized() {
  if (!initPromise) {
    initPromise = initializeDatabase().catch((err) => {
      // Reset cached promise on failure so the next request can retry cleanly
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

let dbClosed = false;
export async function checkpointAndCloseDatabase() {
  if (dbClosed) return;
  dbClosed = true;
  if (!isTursoRemote) {
    try {
      await client.execute('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch {
      // ignore checkpoint errors during shutdown
    }
  }
  try {
    client.close();
  } catch {
    // ignore close errors
  }
}

export default db;
