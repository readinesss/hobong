import { expect, test } from '@playwright/test';
import { collectErrors, fixture, openApp, storedData } from './helpers.ts';

test('인사정보 없이 생활 성장, 직종 전환과 교감 보존', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await page.getByRole('button', { name: '공무원·공무직·인턴 생활 모드' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이와 나의 생활' });
  await dialog.getByRole('button', { name: '교감', exact: true }).click();
  await expect(dialog.getByText('생활의 깃 · 1일')).toBeVisible();
  await dialog.getByRole('button', { name: '근무조건 설정' }).click();
  await dialog.getByLabel('직업', { exact: true }).selectOption('intern');
  await dialog.getByRole('button', { name: '다음·건너뛰기' }).click();
  await dialog.getByRole('button', { name: '다음·건너뛰기' }).click();
  await dialog.getByRole('button', { name: '기록 확인 및 적용' }).click();
  await expect(dialog.getByText('인턴 · 호칭 미정')).toBeVisible();
  await dialog.getByRole('button', { name: '새로운 일터' }).click();
  await dialog.getByLabel('직업', { exact: true }).selectOption('civil');
  await dialog.getByLabel('입직 경로').selectOption('policeGeneral');
  await dialog.getByRole('button', { name: '다음·건너뛰기' }).click();
  await dialog.getByRole('button', { name: '다음·건너뛰기' }).click();
  await dialog.getByRole('button', { name: '기록 확인 및 적용' }).click();
  await expect(dialog.getByText('일반직 경찰청 구분모집 (경찰행정직 행정관)')).toBeVisible();
  await expect(dialog.getByText('생활의 깃 · 1일')).toBeVisible();
  expect(await storedData(page)).toBeNull();
  await page.reload();
  await page.getByRole('button', { name: '공무원·공무직·인턴 생활 모드' }).click();
  await expect(dialog.getByText('생활의 깃 · 1일')).toBeVisible();
  expect(errors).toEqual([]);
});

test('기존 공무원 인사 프로필과 생활 성장 분리', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  const before = (await storedData(page))?.profile;
  await page.getByRole('button', { name: '나의 생활 성장' }).click();
  await page
    .getByRole('dialog', { name: '호봉이와 나의 생활' })
    .getByRole('button', { name: '교감', exact: true })
    .click();
  expect((await storedData(page))?.profile).toEqual(before);
});
