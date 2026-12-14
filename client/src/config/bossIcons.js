const FIRST_BOSS_ICON_PATH = 1;
const LAST_BOSS_ICON_PATH = 20;
const INSTANCE_MATRIX_CELLS = {
  1: 'r1-c1',
  2: 'r1-c2',
  3: 'r2-c1',
  4: 'r2-c2',
};

export function bossIconPath(code) {
  const match = /^bleach_path_(\d+)_instance_(\d+)_boss$/.exec(code || '');
  if (!match) return null;

  const pathNumber = Number(match[1]);
  const instanceNumber = Number(match[2]);
  const matrixCell = INSTANCE_MATRIX_CELLS[instanceNumber];
  if (pathNumber < FIRST_BOSS_ICON_PATH || pathNumber > LAST_BOSS_ICON_PATH || !matrixCell) return null;

  return `/boss-icons/path${pathNumber}/splitanimage-${matrixCell}.webp`;
}
