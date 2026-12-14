const ROOT = '/assets/bgm';

export const BGM_TRACKS = [
  { id: 'number-one-bankai', label: 'Number One (Bankai)', src: `${ROOT}/number-one-bankai.mp4` },
  { id: 'escalon', label: 'Escalon', src: `${ROOT}/escalon.mp3` },
  { id: 'clavar-la-espada', label: 'Clavar La Espada', src: `${ROOT}/clavar-la-espada.mp3` },
  { id: 'number-one', label: 'Number One', src: `${ROOT}/number-one.mp3` },
  { id: 'standup-be-strong', label: 'Stand Up Be Strong', src: `${ROOT}/standup-be-strong.mp3` },
  { id: 'treachery', label: 'Treachery', src: `${ROOT}/treachery.mp3` },
];

export const DEFAULT_BGM_TRACK = BGM_TRACKS[0].id;
