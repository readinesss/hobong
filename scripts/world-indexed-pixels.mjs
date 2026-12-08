import { chromium } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';

const dir = 'artifacts/indexed-ab';
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const results = [];
let failures = 0;
try {
  for (const altitude of [0, 15]) {
    const scene = altitude ? 'flight-15m' : 'river';
    const frames = [];
    for (const mode of ['expanded', 'indexed']) {
      const page = await browser.newPage({
        viewport: { width: 960, height: 540 },
        deviceScaleFactor: 1,
      });
      try {
        const url = new URL('../dist/hobong-world.html?bench=river&fixed=1', import.meta.url);
        if (mode === 'expanded') url.searchParams.set('indices', '0');
        if (altitude) {
          url.searchParams.set('scene', 'flight');
          url.searchParams.set('altitude', String(altitude));
        }
        await page.goto(url.href);
        const result = page.locator('#world-bench-result');
        await result.filter({ hasText: /"status"/ }).waitFor({ timeout: 45000 });
        const frame = JSON.parse(await result.textContent());
        if (frame.status !== 'ok' || frame.actorIndexing !== mode) {
          throw new Error('fixed render failed: ' + frame.status);
        }
        const raw = Buffer.from(frame.rgba, 'base64');
        if (raw.length !== frame.width * frame.height * 4) throw new Error('invalid framebuffer');
        const png = Buffer.from(frame.png.split(',')[1], 'base64');
        writeFileSync(dir + '/' + scene + '-' + mode + '.png', png);
        frames.push({ raw, hash: createHash('sha256').update(raw).digest('hex') });
      } finally {
        await page.close();
      }
    }
    const [a, b] = frames;
    if (a.raw.length !== b.raw.length) throw new Error('different framebuffer sizes');
    let changedPixels = 0;
    let maxChannelDelta = 0;
    let variedPixels = 0;
    for (let i = 0; i < a.raw.length; i += 4) {
      let delta = 0;
      for (let j = 0; j < 4; j += 1) {
        delta = Math.max(delta, Math.abs(a.raw[i + j] - b.raw[i + j]));
      }
      if (delta) changedPixels += 1;
      maxChannelDelta = Math.max(maxChannelDelta, delta);
      if (a.raw[i] !== a.raw[0] || a.raw[i + 1] !== a.raw[1] || a.raw[i + 2] !== a.raw[2]) {
        variedPixels += 1;
      }
    }
    if (!variedPixels || changedPixels) failures += 1;
    results.push({
      scene,
      changedPixels,
      maxChannelDelta,
      variedPixels,
      expandedHash: a.hash,
      indexedHash: b.hash,
    });
  }
} finally {
  await browser.close();
}
writeFileSync(dir + '/pixels.json', JSON.stringify(results, null, 2) + '\n');
console.log(JSON.stringify(results, null, 2));
if (failures) process.exitCode = 1;
