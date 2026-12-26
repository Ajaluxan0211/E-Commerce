import 'dotenv/config';
import readline from 'node:readline';
import bcrypt from 'bcryptjs';
import db, { initializeDatabase } from '../config/database.js';
import { UserModel } from '../models/User.js';
import { validatePasswordStrength } from '../controllers/authController.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LEGACY_SEEDED_EMAIL = 'admin@aurexa.com';
const BCRYPT_ROUNDS = 10;

function parseFlags(argv) {
  const flags = new Set(argv.filter((a) => a.startsWith('--')));
  return {
    replaceSeeded: flags.has('--replace-seeded'),
    addAdmin: flags.has('--add-admin'),
    resetPassword: flags.has('--reset-password'),
    help: flags.has('--help') || flags.has('-h'),
  };
}

function askLine(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(String(answer || '').trim());
    });
  });
}

function askHiddenPassword(promptText) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      rl.question(promptText, (ans) => {
        rl.close();
        resolve(String(ans || ''));
      });
      return;
    }

    process.stdout.write(promptText);
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    let password = '';
    const onData = (ch) => {
      const char = String(ch);
      if (char === '\n' || char === '\r' || char === '\u0004') {
        stdin.setRawMode(Boolean(wasRaw));
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(password);
      } else if (char === '\u0003') {
        stdin.setRawMode(Boolean(wasRaw));
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        reject(new Error('Setup cancelled by user.'));
      } else if (char === '\u007f' || char === '\b') {
        if (password.length > 0) {
          password = password.slice(0, -1);
          process.stdout.write('\b \b');
        }
      } else {
        // Handle pasted multi-character chunks cleanly
        for (const c of char) {
          if (c >= ' ') {
            password += c;
            process.stdout.write('*');
          }
        }
      }
    };

    stdin.on('data', onData);
  });
}

function printUsage() {
  console.log(`
AUREXA — Secure Owner Administrator Setup CLI
=============================================
Usage:
  npm run setup:admin                         One-time interactive owner setup
  npm run setup:admin -- --replace-seeded     Create your owner admin & deactivate legacy seeded admin
  npm run setup:admin -- --reset-password     Rotate password for an existing administrator account
  npm run setup:admin -- --add-admin          Explicitly authorize adding an additional administrator

Optional non-interactive environment variables (never pass passwords on command-line arguments):
  ADMIN_NAME="Your Name" ADMIN_EMAIL="owner@yourdomain.com" ADMIN_PASSWORD="..." npm run setup:admin
`);
}

async function main() {
  const flags = parseFlags(process.argv.slice(2));
  if (flags.help) {
    printUsage();
    process.exit(0);
  }

  await initializeDatabase();

  const existingAdmins = await db.all(
    "SELECT id, name, email, active, created_at FROM users WHERE role = 'admin' ORDER BY id ASC"
  );

  const activeAdmins = existingAdmins.filter((a) => Boolean(a.active));
  const customOwnerAdmins = activeAdmins.filter(
    (a) => String(a.email).toLowerCase() !== LEGACY_SEEDED_EMAIL
  );
  const seededAdmin = activeAdmins.find(
    (a) => String(a.email).toLowerCase() === LEGACY_SEEDED_EMAIL
  );

  console.log('\n======================================================');
  console.log('  AUREXA — Owner Administrator Security Setup');
  console.log('======================================================');

  // Mode A: Password rotation for an existing administrator
  if (flags.resetPassword) {
    if (existingAdmins.length === 0) {
      console.error('Error: No administrator account exists yet. Run `npm run setup:admin` first.');
      process.exit(1);
    }
    const targetEmailRaw =
      process.env.ADMIN_EMAIL ||
      (await askLine(`Administrator email to update [${existingAdmins[0].email}]: `)) ||
      existingAdmins[0].email;
    const targetEmail = String(targetEmailRaw).trim().toLowerCase();

    const adminRow = await db.get(
      "SELECT id, name, email, role FROM users WHERE LOWER(email) = LOWER(?) AND role = 'admin'",
      targetEmail
    );
    if (!adminRow) {
      console.error(`Error: No administrator account found matching "${targetEmail}".`);
      process.exit(1);
    }

    const newPass =
      process.env.ADMIN_PASSWORD || (await askHiddenPassword('Enter new administrator password: '));
    if (!process.env.ADMIN_PASSWORD) {
      const confirmPass = await askHiddenPassword('Confirm new administrator password: ');
      if (newPass !== confirmPass) {
        console.error('Error: Passwords do not match.');
        process.exit(1);
      }
    }

    const pwErr = validatePasswordStrength(newPass);
    if (pwErr) {
      console.error(`Error: ${pwErr}`);
      process.exit(1);
    }

    const nextHash = bcrypt.hashSync(String(newPass), BCRYPT_ROUNDS);
    await db.run(
      'UPDATE users SET password_hash = ?, active = 1, token_version = COALESCE(token_version, 0) + 1 WHERE id = ?',
      nextHash,
      adminRow.id
    );

    console.log(`\n[SUCCESS] Password updated for administrator "${adminRow.email}".`);
    console.log('All previous administrator sessions have been revoked automatically.\n');
    process.exit(0);
  }

  // Mode B: Prevent unauthorized repeated administrator setup when a custom owner already exists
  if (customOwnerAdmins.length > 0 && !flags.addAdmin) {
    console.error(
      `\n[BLOCKED] An owner administrator account is already configured (${customOwnerAdmins
        .map((a) => a.email)
        .join(', ')}).`
    );
    console.error(
      'Repeated administrator setup is disabled by default for security.\n' +
        '• To change an existing admin password, sign in at /admin/login -> Store Settings, or run:\n' +
        '    npm run setup:admin -- --reset-password\n' +
        '• To explicitly add another administrator from the server shell, run:\n' +
        '    npm run setup:admin -- --add-admin\n'
    );
    process.exit(1);
  }

  // Mode C: Handle transition from legacy seeded admin (admin@aurexa.com) to personal owner account
  let shouldDeactivateSeeded = false;
  if (seededAdmin && customOwnerAdmins.length === 0 && !flags.addAdmin) {
    console.log(`Detected legacy seeded administrator account: ${seededAdmin.email}`);
    if (flags.replaceSeeded) {
      shouldDeactivateSeeded = true;
    } else if (process.stdin.isTTY && !process.env.ADMIN_EMAIL) {
      const ans = await askLine(
        `Create your personal owner account and deactivate "${seededAdmin.email}"? [Y/n]: `
      );
      if (ans.toLowerCase() === 'n' || ans.toLowerCase() === 'no') {
        console.log(
          'Keeping existing seeded account active. Proceeding only if --add-admin or replacement is confirmed.'
        );
        const proceedAns = await askLine('Still create your new owner admin account alongside it? [y/N]: ');
        if (proceedAns.toLowerCase() !== 'y' && proceedAns.toLowerCase() !== 'yes') {
          console.log('Setup cancelled — no changes made.');
          process.exit(0);
        }
      } else {
        shouldDeactivateSeeded = true;
      }
    } else {
      console.error(
        `\n[NOTICE] Default seeded administrator (${seededAdmin.email}) currently exists.`
      );
      console.error(
        'Pass `--replace-seeded` to create your personal owner account and deactivate the default seeded admin,\n' +
          'or `--add-admin` to keep both active.\n'
      );
      process.exit(1);
    }
  }

  const nameInput =
    process.env.ADMIN_NAME || (await askLine('Owner Full Name [Aurexa Store Owner]: ')) || 'Aurexa Store Owner';
  const cleanName = String(nameInput).trim();
  if (cleanName.length < 2) {
    console.error('Error: Owner full name must be at least 2 characters.');
    process.exit(1);
  }

  const emailInput = process.env.ADMIN_EMAIL || (await askLine('Owner Email Address: '));
  const cleanEmail = String(emailInput || '').trim().toLowerCase();
  if (!EMAIL_REGEX.test(cleanEmail)) {
    console.error('Error: Please provide a valid email address.');
    process.exit(1);
  }
  if (shouldDeactivateSeeded && cleanEmail === LEGACY_SEEDED_EMAIL) {
    console.error(
      `Error: Please choose your own personal owner email address (different from ${LEGACY_SEEDED_EMAIL}), or use --reset-password.`
    );
    process.exit(1);
  }

  const passwordInput =
    process.env.ADMIN_PASSWORD || (await askHiddenPassword('Choose Strong Password (min 8 chars, letters + numbers): '));
  if (!process.env.ADMIN_PASSWORD) {
    const confirmInput = await askHiddenPassword('Confirm Password: ');
    if (passwordInput !== confirmInput) {
      console.error('Error: Password and confirmation do not match.');
      process.exit(1);
    }
  }

  const pwError = validatePasswordStrength(passwordInput);
  if (pwError) {
    console.error(`Error: ${pwError}`);
    process.exit(1);
  }

  const existingAccount = await UserModel.findByEmailWithHash(cleanEmail);
  if (existingAccount && existingAccount.role === 'admin') {
    console.error(
      `Error: "${cleanEmail}" is already an administrator. Use \`npm run setup:admin -- --reset-password\` to change its password.`
    );
    process.exit(1);
  }

  const ownerRecord = await db.transaction(async (tx) => {
    let createdOrPromoted;
    if (existingAccount) {
      const nextHash = bcrypt.hashSync(String(passwordInput), BCRYPT_ROUNDS);
      await tx.run(
        `
          UPDATE users
          SET name = ?, password_hash = ?, role = 'admin', active = 1,
              token_version = COALESCE(token_version, 0) + 1
          WHERE id = ?
        `,
        cleanName,
        nextHash,
        existingAccount.id
      );
      createdOrPromoted = { id: existingAccount.id, name: cleanName, email: cleanEmail, role: 'admin' };
    } else {
      const hash = bcrypt.hashSync(String(passwordInput), BCRYPT_ROUNDS);
      const res = await tx.run(
        "INSERT INTO users (name, email, password_hash, role, phone, address, city, active, token_version) VALUES (?, ?, ?, 'admin', '', '', '', 1, 0)",
        cleanName,
        cleanEmail,
        hash
      );
      createdOrPromoted = {
        id: Number(res.lastInsertRowid),
        name: cleanName,
        email: cleanEmail,
        role: 'admin',
      };
    }

    if (
      shouldDeactivateSeeded &&
      seededAdmin &&
      Number(seededAdmin.id) !== Number(createdOrPromoted.id)
    ) {
      await tx.run(
        'UPDATE users SET active = 0, token_version = COALESCE(token_version, 0) + 1 WHERE id = ?',
        seededAdmin.id
      );
    }
    return createdOrPromoted;
  });

  console.log('\n[SUCCESS] Owner Administrator Account Configured!');
  console.log(`  • Name  : ${ownerRecord.name}`);
  console.log(`  • Email : ${ownerRecord.email}`);
  console.log(`  • Role  : ${ownerRecord.role}`);
  if (shouldDeactivateSeeded && seededAdmin) {
    console.log(`  • Legacy seeded account (${seededAdmin.email}) deactivated & sessions revoked.`);
  }
  console.log('  • Login : http://localhost:5173/admin/login\n');
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
