const RARITIES = {
  common: { value: 'common', label: 'Common', color: '#8A8A8A' },
  rare: { value: 'rare', label: 'Rare', color: '#2E73C8' },
  epic: { value: 'epic', label: 'Epic', color: '#8C45C7' },
  mythic: { value: 'mythic', label: 'Mythic', color: '#C13E8A' },
  legendary: { value: 'legendary', label: 'Legendary', color: '#D28A18' },
  almighty: { value: 'almighty', label: 'Almighty', color: '#B80D0D' },
};

const CHARACTER_RARITY_RULES = [
  [RARITIES.legendary, /\b(kenpachi zaraki|byakuya kuchiki|ulquiorra cifer|coyote starrk|barragan luisenbarn|jugram haschwalth|ury|lille barro|gerard valkyrie|pernida parnkgjas|askin nakk|sosuke aizen|aizen —|aizen -)/i],
  [RARITIES.mythic, /\b(grimmjow jaegerjaquez|nnoitra gilga|yammy llargo|tier harribel|gin ichimaru|kaname t|sajin komamura|bambietta basterbine|bazz-b|bazz b|shukuro tsukishima|shūkurō tsukishima|tsukishima|ginj)/i],
  [RARITIES.epic, /\b(renji abarai|ikkaku madarame|wonderweiss margela|szayelaporro granz|zommari rureaux|t.{0,4}sen|kaname|as nodt|äs nödt|n.{0,3}dt|quilge opie)/i],
  [RARITIES.rare, /\b(grand fisher|acidwire|shrieker|metastacia|jidanbo|shawlong koufang|edrad liones|dordoni|cirucci|gantenbainne|giriko kutsuzawa|jackie tristan|yukio|riruka|moe shishigawara|fishbone d)/i],
  [RARITIES.common, /\b(hexapodus|numb chandelier|last quincy trial)/i],
];

export function characterRarity(boss) {
  const name = boss?.name || '';
  if (/\byhwach\b/i.test(name)) return RARITIES.almighty;

  for (const [rarity, pattern] of CHARACTER_RARITY_RULES) {
    if (pattern.test(name)) return rarity;
  }

  return RARITIES.common;
}
