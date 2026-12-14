const BLEACH_RANKS = {
  E: { name: 'Substitute Soul Reaper', title: "Karakura's Substitute" },
  D: { name: 'Bankai', title: 'Bankai Wielder' },
  C: { name: 'Inner Hollow Awakening', title: 'Inner Hollow Tamer' },
  B: { name: 'Vizard / Hollow Mask', title: 'Visored Soul Reaper' },
  A: { name: 'Vasto Lorde', title: 'Vasto Lorde Form' },
  S: { name: 'Dangai / Mugetsu', title: 'Mugetsu Adept' },
  NATIONAL: { name: 'Fullbringer', title: 'Fullbring Awakening' },
  SS: { name: 'Fullbringer Bankai', title: 'Restored Soul Reaper' },
  SSS: { name: 'TYBW Shikai', title: 'Thousand-Year Blood War Shikai' },
  MONARCH: { name: 'True Shikai', title: 'Dual Zangetsu Wielder' },
  SHADOW_MONARCH: { name: 'Hollow Shikai', title: 'Hollow Shikai Unleashed' },
  HORN_OF_SALVATION: { name: 'Horn of Salvation', title: 'Horn of Salvation Unleashed' },
  HORN_TRUE_BANKAI: { name: 'True Bankai', title: 'True Bankai Wielder' },
};

export function bleachRank(code, fallbackName = '', fallbackTitle = '') {
  return BLEACH_RANKS[code] || { name: fallbackName, title: fallbackTitle };
}

export function themeHunterData(data) {
  if (!data?.hunter) return data;
  const rank = bleachRank(data.hunter.rank_code, data.hunter.rank_name, data.hunter.rank_title);
  return { ...data, hunter: { ...data.hunter, rank_name: rank.name, rank_title: rank.title } };
}
