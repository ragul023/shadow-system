import { AppError } from '../utils/http.js';

export async function assertOwnedRealm(client, userId, realmId) {
  if (!realmId) return null;
  const { rows } = await client.query(
    'SELECT id FROM world_regions WHERE id = $1 AND user_id = $2',
    [realmId, userId]
  );
  if (!rows[0]) throw new AppError(400, 'INVALID_REALM', 'Choose one of your own unlocked or locked realms.');
  return rows[0].id;
}
