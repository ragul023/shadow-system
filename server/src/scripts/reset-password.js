import readline from 'node:readline';
import { pool, withTransaction } from '../config/database.js';
import { recordAuditLog } from '../services/auditService.js';
import { hashPassword } from '../utils/password.js';

function ask(prompt) {
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(prompt, (answer) => {
      rl.close();
      resolve(answer);
    });
    rl.once('SIGINT', () => {
      rl.close();
      reject(new Error('Password reset cancelled.'));
    });
  });
}

function askSecret(prompt) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('Run this command in an interactive terminal so the password can be entered privately.');
  }

  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });
    rl._writeToOutput = (value) => {
      if (value === prompt) {
        process.stdout.write(prompt);
      } else if (/^[\r\n]+$/.test(value)) {
        process.stdout.write('\n');
      } else if (value === '\b \b') {
        process.stdout.write(value);
      } else {
        process.stdout.write('*'.repeat(Array.from(value).length));
      }
    };
    rl.question(prompt, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
    rl.once('SIGINT', () => {
      rl.close();
      reject(new Error('Password reset cancelled.'));
    });
  });
}

async function main() {
  const email = (await ask('Account email: ')).trim().toLowerCase();
  if (!email) throw new Error('Account email is required.');

  const password = await askSecret('New password (12–128 characters): ');
  const confirmation = await askSecret('Confirm new password: ');
  if (password.length < 12 || password.length > 128) {
    throw new Error('Password must be between 12 and 128 characters.');
  }
  if (password !== confirmation) throw new Error('Passwords do not match.');

  const passwordHash = await hashPassword(password);
  await withTransaction(async (client) => {
    const { rows } = await client.query(
      'SELECT id, email FROM users WHERE LOWER(email) = $1 FOR UPDATE',
      [email]
    );
    const user = rows[0];
    if (!user) throw new Error('No account found for that email.');

    await client.query(
      'UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1',
      [user.id, passwordHash]
    );
    await client.query(
      'UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL',
      [user.id]
    );
    await recordAuditLog(client, {
      userId: user.id,
      action: 'AUTH_PASSWORD_ADMIN_RESET',
      entityType: 'user',
      entityId: user.id,
      details: { method: 'local_admin_cli' },
    });
  });

  console.log('Password reset complete. Sign in with the new password.');
}

main()
  .catch((error) => {
    console.error(`[PASSWORD RESET] ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
