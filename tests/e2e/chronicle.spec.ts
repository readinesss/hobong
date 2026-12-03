import { expect, test } from '@playwright/test';
import { closeDialogs, makeSeed, openApp, storedData } from './helpers.ts';

test('공직 연대기는 저장된 경력만 보여 주고 프로필을 바꾸지 않는다', async ({ page }) => {
  await openApp(page, {
    hash: 'badges',
    seed: makeSeed({ grade: 8, gradeDate: '2024-07-01', stepAsOf: '2026-11-24' }),
  });
  await closeDialogs(page);
  const chronicle = page.locator('#career-chronicle');
  await expect(chronicle).toBeVisible();
  const before = (await storedData(page))?.profile;
  await chronicle.locator('summary').click();
  await expect(chronicle.locator('li')).toHaveCount(3);
  await expect(chronicle.locator('li').first()).toContainText('첫 임용');
  await expect(chronicle.locator('li').nth(1)).toContainText('현 직급·계급 임용');
  await expect(chronicle.locator('li').last()).toContainText('5호봉 기록 기준일');
  expect((await storedData(page))?.profile).toEqual(before);
});
