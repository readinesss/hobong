import { expect, test } from '@playwright/test';
import { closeDialogs, makeSeed, openApp, storedData } from './helpers.ts';

test('종류 선택만으로 저장하지 않고 적용한 분 단위 조퇴가 남는다', async ({ page }) => {
  await openApp(page, { hash: 'leave', seed: makeSeed() });
  await closeDialogs(page);
  const entry = page.locator('#leave-entry');
  await entry.getByRole('button', { name: '1일', exact: true }).click();
  expect((await storedData(page))?.leave.records).toHaveLength(0);
  await entry.locator('#leave-time-kind').selectOption('early');
  await entry.getByLabel('시간', { exact: true }).fill('0');
  await entry.getByLabel('분', { exact: true }).fill('35');
  expect((await storedData(page))?.leave.records).toHaveLength(0);
  await entry.locator('#leave-apply').click();
  const records = (await storedData(page))?.leave.records;
  expect(records).toHaveLength(1);
  expect(records?.[0]).toMatchObject({ kind: 'early', hours: 35 / 60 });
  await expect(entry.locator('#leave-apply')).toBeDisabled();
  await expect(page.locator('#leave-records')).toContainText('조퇴 35분');
  await expect(page.locator('#leave-calendar [data-date="2026-11-25"]')).toContainText('35분');
  await page.reload();
  await page.goto(page.url().split('#')[0] + '#leave');
  await expect(page.locator('#leave-records')).toContainText('조퇴 35분');
});
