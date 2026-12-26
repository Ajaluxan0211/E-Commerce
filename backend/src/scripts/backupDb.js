import 'dotenv/config';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseOutArg(argv) {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' && argv[i + 1]) {
      return argv[i + 1];
    }
    if (argv[i].startsWith('--out=')) {
      return argv[i].slice('--out='.length);
    }
  }
  return '';
}

const sourceDbPath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.resolve(__dirname, '../../data/aurexa.db');

if (!fs.existsSync(sourceDbPath)) {
  console.error(`[Backup Error]: Source SQLite database not found at ${sourceDbPath}`);
  process.exit(1);
}

const customOut = parseOutArg(process.argv.slice(2));
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const defaultBackupsDir = path.resolve(__dirname, '../../backups');
const destDbPath = customOut
  ? path.resolve(customOut)
  : path.join(defaultBackupsDir, `aurexa-backup-${stamp}.db`);

if (path.resolve(destDbPath) === path.resolve(sourceDbPath)) {
  console.error('[Backup Error]: Backup destination path must differ from the active database path.');
  process.exit(1);
}

fs.mkdirSync(path.dirname(destDbPath), { recursive: true });
if (fs.existsSync(destDbPath)) {
  console.error(`[Backup Error]: Destination file already exists: ${destDbPath}`);
  process.exit(1);
}

// Create a consistent, self-contained snapshot safely even while WAL mode is active
const srcDb = new DatabaseSync(sourceDbPath);
try {
  srcDb.exec('PRAGMA busy_timeout = 5000;');
  const escapedDest = destDbPath.replace(/'/g, "''");
  srcDb.exec(`VACUUM INTO '${escapedDest}';`);
} finally {
  srcDb.close();
}

// Verify integrity and foreign-key consistency of the generated backup snapshot
const verifyDb = new DatabaseSync(destDbPath, { readOnly: true });
try {
  const integrity = verifyDb.prepare('PRAGMA integrity_check;').get();
  const fkViolations = verifyDb.prepare('PRAGMA foreign_key_check;').all();
  if (integrity?.integrity_check !== 'ok' || fkViolations.length > 0) {
    throw new Error(
      `Backup integrity check failed (integrity=${integrity?.integrity_check}, fkViolations=${fkViolations.length})`
    );
  }

  const summary = {
    users: verifyDb.prepare('SELECT COUNT(*) AS c FROM users').get().c,
    activeAdmins: verifyDb
      .prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND active = 1")
      .get().c,
    categories: verifyDb.prepare('SELECT COUNT(*) AS c FROM categories').get().c,
    products: verifyDb.prepare('SELECT COUNT(*) AS c FROM products').get().c,
    orders: verifyDb.prepare('SELECT COUNT(*) AS c FROM orders').get().c,
    promos: verifyDb.prepare('SELECT COUNT(*) AS c FROM promo_codes').get().c,
  };

  const sizeBytes = fs.statSync(destDbPath).size;
  console.log('[AUREXA SQLite Backup Complete]');
  console.log(`  Source DB : ${sourceDbPath}`);
  console.log(`  Backup DB : ${destDbPath} (${(sizeBytes / 1024).toFixed(1)} KB)`);
  console.log('  Integrity : ok (0 foreign-key violations)');
  console.log(
    `  Records   : ${summary.users} users (${summary.activeAdmins} active admin), ${summary.categories} categories, ${summary.products} products, ${summary.orders} orders, ${summary.promos} promos`
  );
} finally {
  verifyDb.close();
}
