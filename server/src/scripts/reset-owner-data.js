import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { env } from '../config/env.js';
import { pool, withTransaction } from '../config/database.js';
import { bootstrapHunterAccount } from '../db/bootstrapUser.js';

async function main() {
  const prompt = readline.createInterface({ input, output });
  let uploadedFiles = [];
  let displayName = '';

  try {
    const email = (await prompt.question('Owner account email to reset: ')).trim().toLowerCase();

    await withTransaction(async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(hashtext('shadow-owner-data-reset-v1'))");
      const { rows } = await client.query(
        `SELECT u.*, COALESCE(up.display_name, hp.hunter_name, 'Soul Reaper') AS reset_display_name
         FROM users u
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN hunter_profiles hp ON hp.user_id = u.id
         WHERE LOWER(u.email) = $1
         FOR UPDATE OF u`,
        [email]
      );
      const owner = rows[0];
      if (!owner) throw new Error('No account exists for that email. Nothing was changed.');
      if (!owner.is_owner) throw new Error('That account is not marked as the owner. Nothing was changed.');

      displayName = owner.reset_display_name;
      const confirmation = (await prompt.question(
        `This will erase all app progress, quests, rewards, settings, and history for ${owner.email}, but preserve the account and password. Type RESET to continue: `
      )).trim();
      if (confirmation !== 'RESET') throw new Error('Reset cancelled. Nothing was changed.');

      const [designAssets, evidenceFiles] = await Promise.all([
        client.query('SELECT stored_name FROM design_assets WHERE user_id = $1', [owner.id]),
        client.query('SELECT stored_name FROM evidence_files WHERE user_id = $1', [owner.id]),
      ]);
      uploadedFiles = [
        ...designAssets.rows.map((row) => ({ directory: path.join(env.uploadDir, 'design-assets'), name: row.stored_name })),
        ...evidenceFiles.rows.map((row) => ({ directory: env.uploadDir, name: row.stored_name })),
      ];

      // Remove audit records explicitly; the user FK is ON DELETE SET NULL.
      await client.query('DELETE FROM audit_logs WHERE user_id = $1', [owner.id]);
      await client.query('DELETE FROM users WHERE id = $1', [owner.id]);
      const { rows: restored } = await client.query(
        `INSERT INTO users (
           id, google_sub, email, password_hash, is_owner, is_active,
           last_login_at, created_at, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
         RETURNING id, email, is_owner`,
        [owner.id, owner.google_sub, owner.email, owner.password_hash, owner.is_owner,
          owner.is_active, owner.last_login_at, owner.created_at]
      );
      await bootstrapHunterAccount(client, restored[0], displayName);
    });

    let removedFiles = 0;
    for (const file of uploadedFiles) {
      const safeName = path.basename(file.name);
      if (!safeName || safeName === '.' || safeName === path.sep) continue;
      try {
        await fs.unlink(path.join(file.directory, safeName));
        removedFiles += 1;
      } catch (error) {
        if (error.code !== 'ENOENT') console.warn(`[RESET] Could not remove uploaded file ${safeName}: ${error.message}`);
      }
    }

    console.log(`Owner app data reset. Account ${displayName} remains with the same email and password.`);
    console.log('A fresh Soul Reaper profile, starter quests, and default data have been created. Existing sessions were cleared.');
    console.log(`Removed ${removedFiles} uploaded files.`);
  } finally {
    prompt.close();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(`[OWNER DATA RESET] ${error.message}`);
  process.exitCode = 1;
});
