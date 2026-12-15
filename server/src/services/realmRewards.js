import { AppError } from '../utils/http.js';

export async function resolveOwnedRealmIds(client, userId, requestedIds, legacyRegionId = null) {
  const ids = [...new Set(requestedIds === undefined
    ? (legacyRegionId ? [legacyRegionId] : [])
    : (requestedIds || []))];
  if (!ids.length) return [];

  const { rows } = await client.query(
    'SELECT id FROM world_regions WHERE user_id=$1 AND id=ANY($2::uuid[])',
    [userId, ids]
  );
  if (rows.length !== ids.length) {
    throw new AppError(400, 'INVALID_REALM', 'Choose only realms that belong to your account.');
  }
  return ids.sort();
}

function splitIntegerAmount(amount, count) {
  const total = Math.max(0, Math.floor(Number(amount) || 0));
  const base = Math.floor(total / count);
  let remainder = total - base * count;
  return Array.from({ length: count }, () => {
    const extra = remainder > 0 ? 1 : 0;
    remainder -= extra;
    return base + extra;
  });
}

export async function allocateRewardAcrossRealms(client, {
  userId,
  idempotencyKey,
  sourceType,
  sourceId,
  regionIds,
  xpAmount,
  coinsAmount,
}) {
  if (!regionIds?.length || !idempotencyKey || !sourceId) return [];
  const xpParts = splitIntegerAmount(xpAmount, regionIds.length);
  const coinParts = splitIntegerAmount(coinsAmount, regionIds.length);
  const allocations = [];
  for (let index = 0; index < regionIds.length; index += 1) {
    await client.query(
      `INSERT INTO realm_reward_allocations
         (user_id,idempotency_key,source_type,source_id,region_id,xp_amount,coins_amount)
       VALUES($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT(idempotency_key,region_id) DO NOTHING`,
      [userId, idempotencyKey, sourceType, sourceId, regionIds[index], xpParts[index], coinParts[index]]
    );
    allocations.push({ regionId: regionIds[index], xpAmount: xpParts[index], coinsAmount: coinParts[index] });
  }
  return allocations;
}
