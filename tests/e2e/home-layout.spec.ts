import { expect, test } from '@playwright/test';
import { makeSeed, openApp } from './helpers.ts';

test('홈 패널 위치 변경·재실행·기본 복원', async ({ page }) => {
  await openApp(page, { seed: makeSeed() });
  await page.locator('#home-layout-edit').click();
  const first = page.locator('[data-home-slot="0"]');
  const sixth = page.locator('[data-home-slot="6"]');
  await first.getByRole('button', { name: '상태창 패널 이동' }).click();
  await sixth.getByRole('button', { name: '연가 패널 이동' }).click();
  await expect(first).toHaveAttribute('data-home-panel', 'leave');
  await page.reload();
  await expect(first).toHaveAttribute('data-home-panel', 'leave');
  await page.locator('#home-layout-edit').click();
  await page.getByRole('button', { name: '기본 배치 복원' }).click();
  await expect(first).toHaveAttribute('data-home-panel', 'status');
});

test('홈 패널을 실제 포인터로 끌고 키보드로 되돌린다', async ({ page, isMobile }) => {
  test.skip(!!isMobile, '마우스 경로는 데스크톱에서 확인한다');
  await page.setViewportSize({ width: 1280, height: 900 });
  await openApp(page, { seed: makeSeed() });
  await page.locator('#home-layout-edit').click();
  const first = page.locator('[data-home-slot="0"]');
  const next = page.locator('[data-home-slot="1"]');
  const source = first.getByRole('button', { name: '상태창 패널 이동' });
  const target = next.getByRole('button', { name: '오늘 패널 이동' });
  const a = await source.boundingBox();
  const b = await target.boundingBox();
  if (!a || !b) throw new Error('패널 손잡이가 보이지 않아요.');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 });
  await expect(page.locator('.floating-home-panel')).toBeVisible();
  await expect(next).toHaveClass(/drag-target/);
  await expect(first.locator('.win')).toBeHidden();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('.floating-home-panel')).toHaveCount(0);
  await expect(first).toHaveAttribute('data-home-panel', 'status');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect(first).toHaveAttribute('data-home-panel', 'today');
  await next.getByRole('button', { name: '상태창 패널 이동' }).press('ArrowLeft');
  await expect(first).toHaveAttribute('data-home-panel', 'status');
});

test('편집 모드 없이 제목 표시줄을 마우스로 끌어 배치를 저장한다', async ({ page, isMobile }) => {
  test.skip(!!isMobile, '마우스 경로');
  await page.setViewportSize({ width: 1280, height: 900 });
  await openApp(page, { seed: makeSeed() });
  const first = page.locator('[data-home-slot="0"]');
  const next = page.locator('[data-home-slot="1"]');
  const a = await first.locator('.win-title').boundingBox();
  const b = await next.locator('.win-title').boundingBox();
  if (!a || !b) throw new Error('제목 표시줄 없음');
  await page.mouse.move(a.x + 16, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + 16, b.y + b.height / 2, { steps: 12 });
  await expect(page.locator('.floating-home-panel')).toBeVisible();
  await expect(next).toHaveClass(/drag-target/);
  await expect(first.locator('.win')).toBeHidden();
  await page.mouse.up();
  await expect(page.locator('.floating-home-panel')).toHaveCount(0);
  await expect(first).toHaveAttribute('data-home-panel', 'today');
  await page.reload();
  await expect(first).toHaveAttribute('data-home-panel', 'today');
});

test('금액은 새로 열 때 가려지고 개별 클릭으로만 공개할 수 있다', async ({ page }) => {
  await openApp(page, { seed: makeSeed() });
  await page.evaluate(() => localStorage.removeItem('hobong.amount-privacy.v1'));
  await page.reload();
  const wallet = page.locator('#wallet');
  const masks = wallet.getByRole('button', { name: '금액 가려짐, 클릭하면 금액 보기' });
  const count = await masks.count();
  expect(count).toBeGreaterThan(1);
  await masks.first().click();
  await expect(masks).toHaveCount(count - 1);
  await wallet.getByTitle('클릭하면 다시 가려요').click();
  await expect(masks).toHaveCount(count);
  await page.reload();
  await expect(masks).toHaveCount(count);
});
