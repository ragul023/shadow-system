const BLEACH_RANKS = {
  E: { name: 'Unseated Soul Reaper', title: 'First Asauchi' },
  D: { name: 'Seated Soul Reaper', title: 'Zanpakuto Bond' },
  C: { name: 'Shikai', title: 'First Release' },
  B: { name: 'Bankai', title: 'Complete Release' },
  A: { name: 'Soul Reaper Captain', title: 'Gotei 13 Captain' },
  S: { name: 'Visored Captain', title: 'Hollowfied Bankai' },
  NATIONAL: { name: 'Royal Guard', title: 'Squad Zero' },
  SS: { name: 'True Bankai', title: 'True Zanpakuto' },
  SSS: { name: 'Final Getsuga Tensho', title: 'Mugetsu' },
  MONARCH: { name: 'Soul King Candidate', title: 'Transcendent Reiatsu' },
  SHADOW_MONARCH: { name: 'True Bankai: Final Form', title: 'Beyond the Blade' },
};

export function bleachRank(code, fallbackName = '', fallbackTitle = '') {
  return BLEACH_RANKS[code] || { name: fallbackName, title: fallbackTitle };
}

export function themeHunterData(data) {
  if (!data?.hunter) return data;
  const rank = bleachRank(data.hunter.rank_code, data.hunter.rank_name, data.hunter.rank_title);
  return { ...data, hunter: { ...data.hunter, rank_name: rank.name, rank_title: rank.title } };
}
