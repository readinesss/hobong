import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const smoke = process.argv.includes('--smoke');
const expanded = process.argv.includes('--expanded');
const flight = process.argv.includes('--flight') || process.argv.includes('--flight-15m');
const altitude = process.argv.includes('--flight-15m') ? 15 : 40;
const matrix = process.argv.includes('--matrix') && !smoke;
const quality = process.argv.includes('--quality') && !smoke;
const modes = quality
  ? [
      ['full', 'dynamic', 'balanced'],
      ['full', 'dynamic', 'low'],
      ['full', 'dynamic', 'high'],
      ['full', 'dynamic', 'auto'],
    ]
  : matrix
    ? [
        ['full', 'dynamic'],
        ['half', 'dynamic'],
        ['full', 'static'],
        ['half', 'static'],
      ]
    : [['full', 'dynamic']];
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const runs = [];
try {
  for (let i = 0; i < (smoke ? 1 : 3); i += 1) {
    const order = i % 2 === 0 ? modes : [...modes].reverse();
    for (const [resolution, pose, qualityMode] of order) {
      const page = await browser.newPage({
        viewport: { width: 960, height: 540 },
        deviceScaleFactor: 1,
      });
      try {
        const url = new URL('../dist/hobong-world.html?bench=river', import.meta.url);
        url.searchParams.set('resolution', resolution);
        url.searchParams.set('pose', pose);
        if (expanded) url.searchParams.set('indices', '0');
        if (flight) {
          url.searchParams.set('scene', 'flight');
          url.searchParams.set('altitude', String(altitude));
        }
        if (process.argv.includes('--sync')) url.searchParams.set('sync', '1');
        if (qualityMode) url.searchParams.set('quality', qualityMode);
        await page.goto(url.href);
        const result = page.locator('#world-bench-result');
        await result.filter({ hasText: /"status"/ }).waitFor({ timeout: 45000 });
        const value = JSON.parse(await result.textContent());
        if (value.status !== 'ok' || !value.timing || value.timing.frames < 1)
          throw new Error(JSON.stringify(value));
        if (!Number.isInteger(value.submittedFrames) || value.submittedFrames < 1)
          throw new Error('no confirmed render submissions');
        if (flight && value.scene !== `flight-${altitude}m-v1`)
          throw new Error('wrong flight scene');
        if (qualityMode && (value.preset !== qualityMode || value.staticPose))
          throw new Error('invalid quality experiment result');
        if (value.actorIndexing !== (expanded ? 'expanded' : 'indexed'))
          throw new Error('wrong actor rendering path');
        if (
          expanded
            ? value.actorVertexBytes !== value.actorExpandedBytes
            : value.actorVertexBytes >= value.actorExpandedBytes
        )
          throw new Error('invalid actor vertex upload size');
        runs.push(value);
      } finally {
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
}
const byPreset = {};
for (const preset of new Set(runs.map((run) => run.preset))) {
  const group = runs.filter((run) => run.preset === preset);
  const p95 = group.map((run) => run.timing.p95).sort((a, b) => a - b);
  byPreset[preset] = {
    medianP95: p95[Math.floor(p95.length / 2)],
    p95Spread: p95.length < 2 ? null : (Math.max(...p95) - Math.min(...p95)) / Math.min(...p95),
    fps: group.map((run) => run.timing.fps),
  };
}
const output = { commit, browser: 'chromium', softwareRendering: true, runs, byPreset };
const dir = fileURLToPath(new URL('../docs/world/bench/', import.meta.url));
mkdirSync(dir, { recursive: true });
const date = new Date().toISOString().slice(0, 10);
writeFileSync(
  dir +
    date +
    '-' +
    commit.slice(0, 12) +
    (flight ? (altitude === 15 ? '-flight-15m' : '-flight') : '') +
    (process.argv.includes('--sync') ? '-sync' : '') +
    (expanded ? '-expanded' : '') +
    '.json',
  JSON.stringify(output, null, 2) + '\n',
);
console.log(JSON.stringify(output, null, 2));
