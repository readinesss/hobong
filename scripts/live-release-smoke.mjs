import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';

const url = 'https://readinesss.github.io/hobong/';
const seed = readFileSync(new URL('../tests/fixtures/backup-v7.json', import.meta.url), 'utf8');
const browser = await chromium.launch();
try {
  for (const width of [360, 720, 1280]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      locale: 'ko-KR',
      timezoneId: 'Asia/Seoul',
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await page.clock.install({ time: new Date('2026-11-25T10:30:00+09:00') });
    const errors = [];
    const requests = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (request) => {
      if (!request.isNavigationRequest() && !/^(data:|blob:)/.test(request.url())) {
        requests.push(request.url());
      }
    });
    await page.goto(url + '#home');
    await page.evaluate((value) => localStorage.setItem('hobong.data', value), seed);
    await page.reload();
    await page.clock.runFor(1200);
    const button = page.getByRole('button', { name: '호봉이의 둥지' });
    await expect(button).toBeVisible();
    const before = await page.evaluate(() => JSON.parse(localStorage.getItem('hobong.data')).data.profile);
    await button.click();
    const dialog = page.getByRole('dialog', { name: '호봉이의 둥지' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: '활발해요' }).click();
    for (let i = 0; i < 2; i += 1) {
      await dialog.getByRole('button', { name: '새잎', exact: true }).click();
      await dialog.getByRole('button', { name: '알 낳기' }).click();
      await dialog.getByRole('button', { name: '알 품기' }).click();
      await dialog.getByRole('button', { name: '알 품기' }).click();
      await dialog.getByRole('button', { name: '부화시키기' }).click();
      await expect(dialog.getByTestId('nest-reveal')).toBeVisible();
      await expect(dialog.getByText('기념 도감 (1/3)', { exact: true })).toBeVisible();
      await dialog.getByRole('button', { name: '둥지로' }).click();
    }
    await dialog.getByRole('button', { name: '닫기' }).click();
    await page.reload();
    await page.clock.runFor(1200);
    await button.click();
    await expect(dialog.getByText('새잎 · 모았어요', { exact: true })).toBeVisible();
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('hobong.data')).data.profile), before);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log('LIVE NORMAL PASS width=' + width + ' profile unchanged, persistent collection, no duplicates, no page errors; subrequests=' + JSON.stringify(requests));
    if (width === 1280) {
      // 기존 저장된 prefs는 읽히지만 쓰기만 거부되는 경우: 실제 UI에서 재현한다.
      await page.evaluate(() => {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (key === 'hobong.prefs') throw new Error('synthetic read-only prefs');
          return set.call(this, key, value);
        };
      });
      await dialog.getByRole('button', { name: '별빛', exact: true }).click();
      await dialog.getByRole('button', { name: '알 낳기' }).click();
      await expect(dialog.getByRole('button', { name: '알 품기' })).toBeVisible();
      await dialog.getByRole('button', { name: '알 품기' }).click();
      const eggLost = await dialog.getByRole('button', { name: '알 낳기' }).isVisible();
      console.log('LIVE RSI write-only failure eggLost=' + eggLost + '; expected safe behavior is retained session egg');
      if (!eggLost) console.log('Hypothesis not reproduced; inspect actual output independently');
    }
    await context.close();
  }
} finally {
  await browser.close();
}
