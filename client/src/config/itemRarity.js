export const ITEM_RARITIES = [
  'common', 'rare', 'mythic', 'epic', 'legendary', 'marvelous',
  'mystic-marvelous', 'god-like', 'almighty', 'life-top',
];

export const ITEM_RARITY_COLORS = {
  common: '#aeb7c2',
  rare: '#65b8ff',
  mythic: '#a684ff',
  epic: '#df61ff',
  legendary: '#f4c45e',
  marvelous: '#ff7c48',
  'mystic-marvelous': '#ff54cb',
  'god-like': '#f2f6ff',
  almighty: '#fff1a8',
  'life-top': '#ffffff',
};

export const rarityIndex = (rarity = 'common') => Math.max(0, ITEM_RARITIES.indexOf(String(rarity).toLowerCase()));
export const isGrandRarity = (rarity) => rarityIndex(rarity) >= rarityIndex('marvelous');
export const isUltraRarity = (rarity) => String(rarity).toLowerCase() === 'life-top';
