import 'dotenv/config';
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@libsql/client';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Strict foreign-key topological order so every parent row exists before child rows
const MIGRATION_TABLES = [
  'users',
  'categories',
  'products',
  'promo_codes',
  'orders',
  'order_items',
  'payments',
  'order_status_history',
  'stock_movements',
  'product_reviews',
  'support_tickets',
  'newsletter_subscribers',
  'site_settings',
  'user_carts',
  'user_addresses',
  'user_wishlists',
  'password_reset_tokens',
];

const FULL_SCHEMA_SQL = `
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
    token_version INTEGER NOT NULL DEFAULT 0,
    avatar_url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    icon TEXT NOT NULL DEFAULT 'Tag',
    image TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sku TEXT DEFAULT NULL,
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
    archived INTEGER NOT NULL DEFAULT 0,
    featured_score INTEGER NOT NULL DEFAULT 85,
    description TEXT NOT NULL,
    image TEXT NOT NULL,
    images_json TEXT NOT NULL DEFAULT '[]',
    specs_json TEXT NOT NULL DEFAULT '[]',
    colors_json TEXT NOT NULL DEFAULT '["#17191f"]',
    variations_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_products_sku ON products(sku) WHERE sku IS NOT NULL AND sku != '';

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_number TEXT NOT NULL UNIQUE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL DEFAULT '',
    shipping_address TEXT NOT NULL,
    address_line2 TEXT NOT NULL DEFAULT '',
    shipping_city TEXT NOT NULL,
    shipping_district TEXT NOT NULL DEFAULT '',
    postal_code TEXT NOT NULL DEFAULT '',
    shipping_country TEXT NOT NULL DEFAULT 'United States',
    delivery_method TEXT NOT NULL DEFAULT 'standard',
    payment_method TEXT NOT NULL DEFAULT 'Cash on Delivery',
    payment_status TEXT NOT NULL DEFAULT 'pending',
    original_subtotal REAL NOT NULL DEFAULT 0,
    product_discount REAL NOT NULL DEFAULT 0,
    subtotal REAL NOT NULL,
    discount REAL NOT NULL DEFAULT 0,
    promo_code TEXT DEFAULT NULL,
    shipping_cost REAL NOT NULL DEFAULT 0,
    tax_amount REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_verification',
    is_verified INTEGER NOT NULL DEFAULT 0,
    verified_at TEXT DEFAULT NULL,
    tracking_number TEXT NOT NULL DEFAULT '',
    delivery_notes TEXT NOT NULL DEFAULT '',
    estimated_delivery TEXT NOT NULL DEFAULT '3–5 Business Days',
    delivered_at TEXT DEFAULT NULL,
    stock_restored INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency ON orders(idempotency_key) WHERE idempotency_key IS NOT NULL;

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    product_image TEXT NOT NULL,
    selected_color TEXT NOT NULL DEFAULT '#17191f',
    selected_variations_json TEXT NOT NULL DEFAULT '{}',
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
    verification_ref TEXT NOT NULL DEFAULT '',
    verified_by INTEGER DEFAULT NULL,
    paid_at TEXT DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS promo_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    discount_type TEXT NOT NULL DEFAULT 'percentage',
    discount_value REAL DEFAULT NULL,
    discount_percent INTEGER NOT NULL,
    min_order REAL NOT NULL DEFAULT 0,
    max_discount REAL DEFAULT NULL,
    starts_at TEXT DEFAULT NULL,
    expires_at TEXT DEFAULT NULL,
    usage_limit INTEGER DEFAULT NULL,
    description TEXT NOT NULL DEFAULT '',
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

  CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
  CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at);
  CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
  CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON order_items(product_id);
  CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments(order_id);
  CREATE INDEX IF NOT EXISTS idx_products_category_archived ON products(category, archived);
  CREATE INDEX IF NOT EXISTS idx_product_reviews_product_id ON product_reviews(product_id);
  CREATE INDEX IF NOT EXISTS idx_password_reset_user_id ON password_reset_tokens(user_id);
`;

function parseArg(argv, name) {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === name && argv[i + 1]) return argv[i + 1];
    if (argv[i].startsWith(`${name}=`)) return argv[i].slice(name.length + 1);
  }
  return '';
}

async function main() {
  const argv = process.argv.slice(2);
  const sourcePath = parseArg(argv, '--source')
    ? path.resolve(parseArg(argv, '--source'))
    : process.env.DB_PATH
      ? path.resolve(process.env.DB_PATH)
      : path.resolve(__dirname, '../../data/aurexa.db');

  const targetArg = parseArg(argv, '--target');
  const targetUrl = targetArg || String(process.env.TURSO_DATABASE_URL || '').trim();
  const targetToken = String(process.env.TURSO_AUTH_TOKEN || '').trim();

  if (!fs.existsSync(sourcePath)) {
    console.error(`[Migrate Error]: Source SQLite database not found at ${sourcePath}`);
    process.exit(1);
  }
  if (!targetUrl) {
    console.error(
      '[Migrate Error]: Set TURSO_DATABASE_URL (and TURSO_AUTH_TOKEN) or pass --target file:///path/to/test.db'
    );
    process.exit(1);
  }
  const isRemote = !targetUrl.startsWith('file:');
  if (isRemote && !targetToken) {
    console.error('[Migrate Error]: TURSO_AUTH_TOKEN is required for remote Turso URLs.');
    process.exit(1);
  }

  // Step 1: Create an isolated, WAL-checkpointed backup snapshot via VACUUM INTO so source DB is NEVER modified
  const tmpSnapshot = path.join(os.tmpdir(), `aurexa-turso-snapshot-${Date.now()}.db`);
  const srcRaw = new DatabaseSync(sourcePath);
  try {
    srcRaw.exec('PRAGMA busy_timeout = 5000;');
    srcRaw.exec(`VACUUM INTO '${tmpSnapshot.replace(/'/g, "''")}';`);
  } finally {
    srcRaw.close();
  }

  const snapDb = new DatabaseSync(tmpSnapshot, { readOnly: true });
  let targetClient = null;

  try {
    const snapIntegrity = snapDb.prepare('PRAGMA integrity_check;').get();
    const snapFk = snapDb.prepare('PRAGMA foreign_key_check;').all();
    if (snapIntegrity?.integrity_check !== 'ok' || snapFk.length > 0) {
      throw new Error(
        `Source snapshot failed integrity check (integrity=${snapIntegrity?.integrity_check}, fk=${snapFk.length})`
      );
    }

    targetClient = createClient({
      url: targetUrl.startsWith('file:') || targetUrl.startsWith('libsql:') || targetUrl.startsWith('https:')
        ? targetUrl
        : pathToFileURL(path.resolve(targetUrl)).href,
      ...(isRemote ? { authToken: targetToken } : {}),
    });

    // Step 2: Ensure full idempotent schema & indexes exist on target Turso/libSQL DB
    await targetClient.execute('PRAGMA foreign_keys = ON;');
    await targetClient.executeMultiple(FULL_SCHEMA_SQL);

    // Step 3: Copy every table in topological FK order inside an atomic write transaction
    const sourceCounts = {};
    const tx = await targetClient.transaction('write');
    try {
      await tx.execute('PRAGMA foreign_keys = ON;');
      for (const table of MIGRATION_TABLES) {
        const exists = snapDb
          .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
          .get(table);
        if (!exists) {
          sourceCounts[table] = 0;
          continue;
        }

        const rows = snapDb.prepare(`SELECT * FROM ${table}`).all();
        sourceCounts[table] = rows.length;
        if (rows.length === 0) continue;

        const targetColsRs = await tx.execute(`PRAGMA table_info('${table}')`);
        const targetColSet = new Set(targetColsRs.rows.map((r) => String(r[1])));

        for (const row of rows) {
          const cols = Object.keys(row).filter((c) => targetColSet.has(c));
          const placeholders = cols.map(() => '?').join(', ');
          const args = cols.map((c) => (row[c] === undefined ? null : row[c]));
          await tx.execute({
            sql: `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`,
            args,
          });
        }
      }

      // Sync sqlite_sequence so future AUTOINCREMENT IDs continue cleanly after highest migrated ID
      const seqExists = snapDb
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'")
        .get();
      if (seqExists) {
        const seqRows = snapDb.prepare('SELECT name, seq FROM sqlite_sequence').all();
        for (const s of seqRows) {
          await tx.execute({
            sql: 'UPDATE sqlite_sequence SET seq = MAX(seq, ?) WHERE name = ?',
            args: [Number(s.seq), String(s.name)],
          });
        }
      }

      // Mark catalog_v2_seeded so target never re-inserts deleted/renamed seed items
      await tx.execute(
        "INSERT OR IGNORE INTO site_settings (key, value) VALUES ('catalog_v2_seeded', '1')"
      );

      await tx.commit();
    } catch (err) {
      await tx.rollback();
      throw err;
    } finally {
      tx.close();
    }

    // Step 4: Post-migration verification across all 17 tables & foreign-key integrity
    const fkCheck = await targetClient.execute('PRAGMA foreign_key_check;');
    if (fkCheck.rows.length > 0) {
      throw new Error(`Target DB reported ${fkCheck.rows.length} foreign-key violation(s) after migration`);
    }

    const mismatches = [];
    for (const table of MIGRATION_TABLES) {
      const rs = await targetClient.execute(`SELECT COUNT(*) AS cnt FROM ${table}`);
      const targetCnt = Number(rs.rows[0]?.[0] || 0);
      const expectedCnt = table === 'site_settings' ? Math.max(sourceCounts[table], 1) : sourceCounts[table];
      if (table === 'site_settings' ? targetCnt < sourceCounts[table] : targetCnt !== expectedCnt) {
        mismatches.push(`${table}: source=${sourceCounts[table]}, target=${targetCnt}`);
      }
    }
    if (mismatches.length > 0) {
      throw new Error(`Post-migration count mismatch: ${mismatches.join('; ')}`);
    }

    const activeAdminRs = await targetClient.execute(
      "SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND active = 1"
    );
    const activeAdmins = Number(activeAdminRs.rows[0]?.[0] || 0);

    console.log('[AUREXA Turso Migration Complete & Verified]');
    console.log(`  Source Snapshot : ${sourcePath} (read-only VACUUM INTO)`);
    console.log(`  Target Database : ${isRemote ? targetUrl.replace(/\/\/[^@]+@/, '//***@') : targetUrl}`);
    console.log(`  Foreign Keys    : 0 violations`);
    console.log(
      `  Verified Counts : ${sourceCounts.users} users (${activeAdmins} active admin), ${sourceCounts.categories} categories, ${sourceCounts.products} products, ${sourceCounts.orders} orders, ${sourceCounts.order_items} order_items, ${sourceCounts.payments} payments, ${sourceCounts.promo_codes} promos`
    );
  } finally {
    snapDb.close();
    if (targetClient) targetClient.close();
    try {
      if (fs.existsSync(tmpSnapshot)) fs.unlinkSync(tmpSnapshot);
    } catch {
      // ignore
    }
  }
}

main().catch((err) => {
  console.error('[AUREXA Turso Migration Failed]:', err.message || err);
  process.exit(1);
});
