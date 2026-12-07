import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fixture, openApp, tick } from './helpers.ts';

for (const [name, time] of [
  ['summer-noon', '2026-06-21T03:00:00Z'],
  ['summer-sunset', '2026-06-21T10:45:00Z'],
  ['winter-noon', '2026-12-21T03:00:00Z'],
  ['winter-night', '2026-12-21T15:00:00Z'],
] as const) {
  test(name, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 844, height: 390 });
    await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world', time });
    const map = page.getByRole('button', { name: /^탐험 지도/ });
    const canvas = map.locator('canvas');
    await expect(canvas).toHaveAttribute('data-renderer', 'webgl');
    await expect(canvas).toHaveAttribute('data-sun-altitude', /^-?\d+\.\d{2}$/);
    await page.mouse.move(430, 205);
    await page.mouse.down();
    await page.mouse.move(430, 48, { steps: 4 });
    await page.mouse.up();
    await tick(page, 400);
    mkdirSync('sky-results', { recursive: true });
    const state = await canvas.evaluate((element: HTMLCanvasElement) => {
      const gl = element.getContext('webgl');
      return {
        ...element.dataset,
        glOK: !!gl && !gl.isContextLost() && gl.getError() === gl.NO_ERROR,
      };
    });
    expect(state.glOK).toBe(true);
    await page.screenshot({ path: 'sky-results/' + name + '.png' });
    if (name === 'summer-noon') {
      for (const [kind, code] of [['rain', 61], ['snow', 71], ['fog', 45]] as const) {
        await page.evaluate((code) => {
          window.dispatchEvent(new CustomEvent('hobong-weather-data', { detail: {
            code, temperature: 4, cloud: 85, isDay: true, updated: Date.now(),
            latitude: 37.6, longitude: 127, windSpeed: 8, windDirection: 90,
          }}));
        }, code);
        await tick(page, 500);
        const particles = Number(await canvas.getAttribute('data-precipitation'));
        if (kind !== 'fog') expect(particles).toBeGreaterThan(0);
        else expect(particles).toBe(0);
        await page.screenshot({ path: 'sky-results/' + kind + '.png' });
      }
    }
    writeFileSync('sky-results/' + name + '.json', JSON.stringify(state, null, 2));
  });
}
