import readline from 'node:readline';
import { pool, withTransaction } from '../config/database.js';
import { bootstrapHunterAccount } from '../db/bootstrapUser.js';
import { recordAuditLog } from '../services/auditService.js';
import { hashPassword } from '../utils/password.js';

function ask(prompt) {
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(prompt, (answer) => { rl.close(); resolve(answer); });
    rl.once('SIGINT', () => { rl.close(); reject(new Error('Account creation cancelled.')); });
  });
}

function askSecret(prompt) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('Run this command in an interactive terminal so the password can be entered privately.');
  }
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (value) => {
      if (value === prompt) process.stdout.write(prompt);
      else if (/^[\r\n]+$/.test(value)) process.stdout.write('\n');
      else if (value === '\b \b') process.stdout.write(value);
      else process.stdout.write('*'.repeat(Array.from(value).length));
    };
    rl.question(prompt, (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer); });
    rl.once('SIGINT', () => { rl.close(); reject(new Error('Account creation cancelled.')); });
  });
}

async function main() {
  const email = (await ask('Account email: ')).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) {
    throw new Error('Enter a valid email address (maximum 320 characters).');
  }
  const displayName = (await ask('Display name: ')).trim();
  if (displayName.length < 2 || displayName.length > 60) {
    throw new Error('Display name must be between 2 and 60 characters.');
  }
  const password = await askSecret('Password (12–128 characters): ');
  const confirmation = await askSecret('Confirm password: ');
  if (password.length < 12 || password.length > 128) throw new Error('Password must be between 12 and 128 characters.');
  if (password !== confirmation) throw new Error('Passwords do not match.');

  const passwordHash = await hashPassword(password);
  await withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('shadow-user-registration'))");
    const { rows } = await client.query('SELECT COUNT(*)::int AS count FROM users');
    if (rows[0].count > 0) {
      throw new Error('An account already exists. Use `npm run auth:reset-password` to reset its password.');
    }
    const { rows: inserted } = await client.query(
      'INSERT INTO users (email, password_hash, is_owner) VALUES ($1, $2, TRUE) RETURNING id, email',
      [email, passwordHash]
    );
    const user = inserted[0];
    await bootstrapHunterAccount(client, user, displayName);
    await recordAuditLog(client, {
      userId: user.id,
      action: 'AUTH_PASSWORD_ACCOUNT_CREATED',
      entityType: 'user',
      entityId: user.id,
      details: { method: 'local_admin_cli' },
    });
  });
  console.log('Account created. Sign in to the app with this email and password.');
}

main()
  .catch((error) => { console.error(`[ACCOUNT CREATE] ${error.message}`); process.exitCode = 1; })
  .finally(() => pool.end());
