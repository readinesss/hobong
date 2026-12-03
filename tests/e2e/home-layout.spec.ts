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
