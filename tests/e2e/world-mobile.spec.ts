import { expect, test } from '@playwright/test';
import { fixture, openApp } from './helpers.ts';

test('좁은 화면에서 이동·시점·실내 조작에 접근할 수 있다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  await expect(map).toBeVisible();
  const right = page.getByRole('button', { name: '오른쪽 이동' });
  await right.scrollIntoViewIfNeeded();
  const b = (await right.boundingBox())!;
  expect(b.height).toBeGreaterThanOrEqual(44);
  await right.click();
  await expect(map).toHaveAttribute('data-world-x', '2');
  await page.getByRole('button', { name: '둥지로 돌아가기' }).click();
  await page.getByRole('button', { name: '집 안으로 들어가기' }).click();
  await expect(map).toHaveAttribute('data-indoors', 'true');
  await page.getByRole('button', { name: '집 밖으로 나가기' }).click();
  await expect(map).toHaveAttribute('data-indoors', 'false');
  await page.getByRole('button', { name: '시점 초기화' }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
