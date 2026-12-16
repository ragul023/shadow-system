const REWARDS_BY_RARITY = {
  common: { xpReward: 100, currencyReward: 75 },
  rare: { xpReward: 250, currencyReward: 175 },
  mythic: { xpReward: 500, currencyReward: 350 },
  epic: { xpReward: 800, currencyReward: 600 },
  legendary: { xpReward: 1200, currencyReward: 900 },
  marvelous: { xpReward: 1600, currencyReward: 1200 },
  'mystic-marvelous': { xpReward: 2000, currencyReward: 1500 },
  'god-like': { xpReward: 2500, currencyReward: 2000 },
  almighty: { xpReward: 3000, currencyReward: 2500 },
  'life-top': { xpReward: 4000, currencyReward: 3500 },
};

export function getAchievementRewards(rarity) {
  return REWARDS_BY_RARITY[String(rarity || '').toLowerCase()] || REWARDS_BY_RARITY.common;
}
