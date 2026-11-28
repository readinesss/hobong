// 도트 마우스 포인터(#25): 글자 그림 → PNG data: URI → CSS.
//
//   node scripts/cursor-css.mjs > src/assets/cursor.css && npx prettier --write src/assets/cursor.css
//
// 그림을 바꿀 때만 다시 돌린다. 만든 CSS 는 App.svelte 가 불러온다(tests/unit/cursor.test.ts 가 그림과 파일이 맞는지 본다).
// CSP 는 img-src data: 를 허용하므로 cursor: url(data:…) 가 그대로 된다. 외부 요청 0건.
// 1x(2px 도트)와 2x(4px 도트)를 image-set 으로 준다. 1x 는 32px 를 넘지 않는다(Windows 커서 한도).
import { deflateSync } from 'node:zlib';

const COLORS = {
  O: [26, 28, 44, 255],
  W: [244, 244, 244, 255],
  B: [65, 166, 246, 255],
  '.': [0, 0, 0, 0],
};

export const ARROW = [
  'O..........',
  'OO.........',
  'OWO........',
  'OWWO.......',
  'OWWWO......',
  'OWWWWO.....',
  'OWWWWWO....',
  'OWWWWWWO...',
  'OWWWWWWWO..',
  'OWWWWOOOOO.',
  'OWWOWWO....',
  'OWO.OWWO...',
  'OO..OWWO...',
  'O....OWWO..',
  '.....OWWO..',
  '......OO...',
];

export const HAND = [
  '.....OO.......',
  '....OWWO......',
  '....OWWO......',
  '....OWWO......',
  '....OWWOOO....',
  '....OWWOWWOOO.',
  '.OO.OWWOWWOWWO',
  'OWWOOWWWWWWWWO',
  'OWWWOWWWWWWWWO',
  '.OWWWWWWWWWWWO',
  '..OWWWWWWWWWWO',
  '..OWWWWWWWWWO.',
  '...OWWWWWWWWO.',
  '....OWWWWWWO..',
  '....OBBBBBBO..',
  '....OOOOOOOO..',
];

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
export function png(grid, scale) {
  const w = grid[0].length * scale;
  const h = grid.length * scale;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y += 1) {
    raw[y * (w * 4 + 1)] = 0;
    for (let x = 0; x < w; x += 1) {
      const ch = grid[Math.floor(y / scale)][Math.floor(x / scale)];
      const [r, g, b, a] = COLORS[ch] ?? COLORS['.'];
      const o = y * (w * 4 + 1) + 1 + x * 4;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
      raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const buf = Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

function cursorValue(grid, hx, hy, fallback) {
  const one = png(grid, 2);
  const two = png(grid, 4);
  // 앞의 url() 은 image-set 을 모르는 브라우저용. 핫스팟은 1x 기준 CSS px
  return {
    plain: `url(${one}) ${hx * 2} ${hy * 2}, ${fallback}`,
    set: `image-set(url(${one}) 1x, url(${two}) 2x) ${hx * 2} ${hy * 2}, ${fallback}`,
  };
}

const arrow = cursorValue(ARROW, 0, 0, 'auto');
const hand = cursorValue(HAND, 5, 0, 'pointer');

export const arrowCursor = arrow;
export const handCursor = hand;

export const css = `/* 도트 마우스 포인터(#25) — scripts/cursor-css.mjs 가 만든 파일. 손으로 고치지 않는다.
 * 켜는 조건: 마우스(hover:hover, pointer:fine) + html[data-cursor='pixel'](설정 '도트 커서') + 고대비가 아님.
 * 글자 입력칸은 기본 I 커서를 그대로 쓴다. 비활성은 not-allowed.
 */
@media (hover: hover) and (pointer: fine) and (forced-colors: none) {
  :root[data-cursor='pixel'] {
    --cur-arrow: ${arrow.plain};
    --cur-hand: ${hand.plain};
  }
  @supports (cursor: image-set(url(data:,) 1x) 0 0, auto) {
    :root[data-cursor='pixel'] {
      --cur-arrow: ${arrow.set};
      --cur-hand: ${hand.set};
    }
  }
  :root[data-cursor='pixel'],
  :root[data-cursor='pixel'] body {
    cursor: var(--cur-arrow);
  }
  :root[data-cursor='pixel'] :is(a[href], button, .btn, .chip, .tab, summary, select, label.switch,
      [role='button'], [role='tab'], [role='switch'], [role='checkbox'], [role='radio'],
      input[type='checkbox'], input[type='radio'], input[type='range'], input[type='file'], input[type='color']) {
    cursor: var(--cur-hand);
  }
  :root[data-cursor='pixel'] :is(input:not([type='checkbox'], [type='radio'], [type='range'], [type='file'], [type='color'], [type='button'], [type='submit']), textarea, [contenteditable='true']) {
    cursor: text;
  }
  :root[data-cursor='pixel'] :is(:disabled, [aria-disabled='true']) {
    cursor: not-allowed;
  }
}
`;
if (import.meta.url === `file://${process.argv[1]}`) process.stdout.write(css);
