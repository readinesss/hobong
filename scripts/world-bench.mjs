import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const smoke = process.argv.includes('--smoke');
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const runs = [];
try {
  for (let i = 0; i < (smoke ? 1 : 3); i += 1) {
    const page = await browser.newPage({
      viewport: { width: 960, height: 540 },
      deviceScaleFactor: 1,
    });
    try {
      await page.goto(new URL('../dist/hobong-world.html?bench=river', import.meta.url).href);
      const result = page.locator('#world-bench-result');
      await result.filter({ hasText: /"status"/ }).waitFor({ timeout: 30000 });
      const value = JSON.parse(await result.textContent());
      if (value.status !== 'ok' || !value.timing) throw new Error(JSON.stringify(value));
      runs.push(value);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
const p95 = runs.map((run) => run.timing.p95);
const spread = p95.length < 2 ? null : (Math.max(...p95) - Math.min(...p95)) / Math.min(...p95);
const output = { commit, browser: 'chromium', softwareRendering: true, runs, p95Spread: spread };
const dir = fileURLToPath(new URL('../docs/world/bench/', import.meta.url));
mkdirSync(dir, { recursive: true });
const date = new Date().toISOString().slice(0, 10);
writeFileSync(
  dir + date + '-' + commit.slice(0, 12) + '.json',
  JSON.stringify(output, null, 2) + '\n',
);
console.log(JSON.stringify(output, null, 2));
