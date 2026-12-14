const ART_ROOT = '/assets/progression';
const ICON_ROOT = `${ART_ROOT}/progression-icons`;

export const DEFAULT_PROFILE_ICON = '/icon-192.webp';

export function progressionIconFor(code) {
  return progressionRewardAssets(code).icon || DEFAULT_PROFILE_ICON;
}

export function notifyProfileIconChanged(code = null) {
  window.dispatchEvent(new CustomEvent('profile-badge-updated', { detail: code }));
}

export const PROGRESSION_REWARDS = {
  E: {
    image: `${ART_ROOT}/sub-soulreaper.jpeg`,
    icon: `${ICON_ROOT}/substitute-soulreaper.webp`,
  },
  D: { image: `${ART_ROOT}/bankai_ichigo.jpeg`, icon: `${ICON_ROOT}/bankai.webp` },
  C: { image: `${ART_ROOT}/inner-hollow-awakening.webp`, icon: `${ICON_ROOT}/inner-hollow-awakening.webp` },
  B: { image: `${ART_ROOT}/vizard-ichigo.webp`, icon: `${ICON_ROOT}/vizard-ichigo.webp` },
  A: { image: `${ART_ROOT}/vastro-lorde.webp`, icon: `${ICON_ROOT}/vastro-lorde.webp` },
  S: { image: `${ART_ROOT}/mugetsu-ichigo.jpeg`, icon: `${ICON_ROOT}/mugetsu.webp` },
  NATIONAL: { image: `${ART_ROOT}/fullbringer-ichigo.webp`, icon: `${ICON_ROOT}/fullbringer.webp` },
  SS: { image: `${ART_ROOT}/fullbringer-enhanced-soulreaper.webp`, icon: `${ICON_ROOT}/fullbringer-bankai.webp` },
  SSS: { image: `${ART_ROOT}/ichigo-tybw-shikai.webp`, icon: `${ICON_ROOT}/shikai-tybw.webp` },
  MONARCH: { image: `${ART_ROOT}/true-shikai.webp`, icon: `${ICON_ROOT}/true-shikai.webp` },
  SHADOW_MONARCH: { image: `${ART_ROOT}/hollowshikai.webp`, icon: `${ICON_ROOT}/hollow-shikai.webp` },
  HORN_OF_SALVATION: { image: `${ART_ROOT}/horn-of-salvation.jpeg`, icon: `${ICON_ROOT}/horn-of-salvation.webp` },
  HORN_TRUE_BANKAI: { image: `${ART_ROOT}/true-bankai.webp`, icon: `${ICON_ROOT}/true-bankai.webp` },
};

export const PROGRESSION_DIALOGUE = {
  E: {
    romaji: 'Koko kara hajimaru. Ichi nichi zutsu, mae e.',
    meaning: 'It begins here. One day at a time, move forward.',
    motivation: 'Your first release is proof that you answered the call. Keep showing up and grow stronger.',
  },
  D: {
    romaji: 'Osore o koete, waga chikara o kaihou shiro.',
    meaning: 'Move beyond fear and release the strength within you.',
    motivation: 'Power is built through discipline. Return tomorrow and sharpen it again.',
  },
  C: {
    romaji: 'Kokoro no yami kara, jibun no michi o mitsukero.',
    meaning: 'Find your own path, even through the darkness within.',
    motivation: 'Face the parts of yourself you avoid. That is where your next strength waits.',
  },
  B: {
    romaji: 'Kamen no oku ni mo, mamoru ishi ga aru.',
    meaning: 'Even behind the mask, there is a will to protect.',
    motivation: 'Let your challenges become focus. Choose what matters and protect your progress.',
  },
  A: {
    romaji: 'Honoo no you ni, taorete mo mata tatsu.',
    meaning: 'Like a flame, rise again even after you fall.',
    motivation: 'A setback is one moment, not your identity. Stand up and take the next step.',
  },
  S: {
    romaji: 'Subete o kakete, ima kono isshun ni shuchuu shiro.',
    meaning: 'Give this moment your full focus and commit to it.',
    motivation: 'Big change comes from brave, focused action. Put your energy into the work in front of you.',
  },
  NATIONAL: {
    romaji: 'Kokoro ga eranda mono o, tsuyosa ni kaero.',
    meaning: 'Turn what your heart has chosen into strength.',
    motivation: 'Your goals become real through deliberate choices. Make one of those choices today.',
  },
  SS: {
    romaji: 'Kizuna o chikara ni, arata na takami e susume.',
    meaning: 'Turn your bonds into strength and climb higher.',
    motivation: 'Build on what you have learned. Your next level is earned one effort at a time.',
  },
  SSS: {
    romaji: 'Hajimari no yaiba o migaki, mae e susume.',
    meaning: 'Sharpen the blade you began with, and keep moving forward.',
    motivation: 'Master the fundamentals. Consistent practice makes difficult things possible.',
  },
  MONARCH: {
    romaji: 'Hontou no jibun o ukeire, tsugi no michi o hirake.',
    meaning: 'Accept your true self and open the way ahead.',
    motivation: 'Be honest about where you are, then keep building toward who you want to become.',
  },
  SHADOW_MONARCH: {
    romaji: 'Kokoro no koe ni kotae, shinka o tsudzukero.',
    meaning: 'Answer the voice within and continue to evolve.',
    motivation: 'You have already come far. Keep your promises to yourself and continue the climb.',
  },
  HORN_OF_SALVATION: {
    romaji: 'Mamoritai mono no tame ni, mou ichido tachiagare.',
    meaning: 'For what you want to protect, rise once more.',
    motivation: 'Remember why you started. Let that purpose carry you through the hard days.',
  },
  HORN_TRUE_BANKAI: {
    romaji: 'Koko ga owari janai. Koko kara, motto tsuyoku naru.',
    meaning: 'This is not the end. From here, become even stronger.',
    motivation: 'A final form is still a beginning. Keep learning, keep training, and keep moving.',
  },
};

export function progressionRewardAssets(code) {
  return PROGRESSION_REWARDS[code] || {};
}

export function progressionDialogue(code) {
  return PROGRESSION_DIALOGUE[code] || {
    romaji: 'Mae e susume. Kimi no michi wa mada tsudzuku.',
    meaning: 'Keep moving forward. Your path is still unfolding.',
    motivation: 'Take the next step with purpose. Progress grows from consistent effort.',
  };
}
