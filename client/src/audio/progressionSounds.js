const SOUND_ROOT = '/assets/progression/sounds';

// The first four sounds match their corresponding early forms. Remaining
// forms use a shuffled, fixed assignment so each form keeps its own sound.
const SOUND_BY_RANK = {
  E: 'sub-soul-reaper.mp3',
  D: 'bankai.mp3',
  C: 'ichigo-inner-hollow.mp3',
  B: 'vizard.mp3',
  A: 'bankai.mp3',
  S: 'vizard.mp3',
  NATIONAL: 'sub-soul-reaper.mp3',
  SS: 'ichigo-inner-hollow.mp3',
  SSS: 'vizard.mp3',
  MONARCH: 'bankai.mp3',
  SHADOW_MONARCH: 'ichigo-inner-hollow.mp3',
  HORN_OF_SALVATION: 'sub-soul-reaper.mp3',
  HORN_TRUE_BANKAI: 'vizard.mp3',
};

export function progressionSoundFor(rankCode) {
  return `${SOUND_ROOT}/${SOUND_BY_RANK[rankCode] || SOUND_BY_RANK.E}`;
}
