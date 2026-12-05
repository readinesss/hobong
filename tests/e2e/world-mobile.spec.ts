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

test('모바일 전체 화면 API 제한 시에도 몰입 모드와 종료 버튼이 작동한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  await page.evaluate(() => {
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false });
  });
  const world = page.locator('[data-world-fullscreen]');
  await page.getByRole('button', { name: '전체 화면', exact: true }).click();
  await expect(world).toHaveAttribute('data-world-fullscreen', 'true');
  const rect = (await world.boundingBox())!;
  expect(rect.width).toBeGreaterThanOrEqual(380);
  expect(rect.height).toBeGreaterThanOrEqual(800);
  expect(Math.abs(rect.x)).toBeLessThan(2);
  expect(Math.abs(rect.y)).toBeLessThan(2);
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  await expect(map).toBeVisible();
  const inViewport = async (name: string) => {
    const b = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
    const size = page.viewportSize()!;
    expect(b.x).toBeGreaterThanOrEqual(-1);
    expect(b.y).toBeGreaterThanOrEqual(-1);
    expect(b.x + b.width).toBeLessThanOrEqual(size.width + 1);
    expect(b.y + b.height).toBeLessThanOrEqual(size.height + 1);
  };
  for (const label of ['위 이동', '아래 이동', '오른쪽 이동', '비행 (F)', '전체 화면 종료']) {
    await inViewport(label);
  }
  await page.getByRole('button', { name: '오른쪽 이동' }).click();
  await expect(map).toHaveAttribute('data-world-x', '2');
  await page.getByRole('button', { name: '비행 (F)', exact: true }).click();
  await inViewport('상승 (R)');
  await inViewport('하강 (V)');
  await page.setViewportSize({ width: 844, height: 390 });
  await inViewport('오른쪽 이동');
  await inViewport('착지 (F)');
  await inViewport('상승 (R)');
  await inViewport('전체 화면 종료');
  await page.getByRole('button', { name: '착지 (F)', exact: true }).click();
  await page.getByRole('button', { name: '전체 화면 종료' }).click();
  await expect(world).toHaveAttribute('data-world-fullscreen', 'false');
});
