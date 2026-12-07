import type { Look } from './look.ts';
import { TRANSPARENT, type Sprite } from './sprite-format.ts';

const digits = [
  '111101101101111',
  '010110010010111',
  '111001111100111',
  '111001111001111',
  '101101111001001',
  '111100111001111',
  '111100111101111',
  '111001010010010',
  '111101111101111',
  '111101111001111',
];

export function seniorMedalRank(rank: unknown): number | undefined {
  if (typeof rank !== 'string' && typeof rank !== 'number') return undefined;
  const n = Number(rank);
  return Number.isInteger(n) && n >= 1 && n <= 9 ? n : undefined;
}

/** Local transient cosmetic, not an appearance-export or personnel record. */
export function withSeniorMedal(look: Look, rank: number | undefined): Look {
  return rank === undefined ? look : { ...look, seniorMedal: rank };
}

export function seniorMedalSprite(rank: number | undefined): Sprite | null {
  const n = seniorMedalRank(rank);
  if (n === undefined) return null;
  const rows = [
    '7.......7',
    '.7.....7.',
    '..7...7..',
    '...747...',
    '..34443..',
    '.3444443.',
    '.3444443.',
    '.3444443.',
    '.3444443.',
    '.3444443.',
    '..34443..',
  ];
  const pixels = Uint8Array.from(rows.join(''), (c) => (c === '.' ? TRANSPARENT : parseInt(c, 16)));
  for (let y = 0; y < 5; y += 1)
    for (let x = 0; x < 3; x += 1)
      if (digits[n]![y * 3 + x] === '1') pixels[(y + 5) * 9 + x + 3] = 0;
  return {
    name: 'senior-medal-' + n,
    w: 9,
    h: 11,
    origin: [4, 3],
    attach: 'neck',
    layer: 90,
    anchors: {},
    skin: false,
    frames: [pixels],
  };
}
