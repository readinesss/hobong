import { expect, test } from '@playwright/test';
import { collectErrors, fixture, openApp, storedData } from './helpers.ts';

test('둥지: 명시적 부화, 중복 없는 도감, 인사정보 불변', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  const before = (await storedData(page))?.profile;
  await page.getByRole('button', { name: '호봉이의 둥지' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이의 둥지' });
  await dialog.getByRole('button', { name: '활발해요' }).click();
  await expect(dialog.getByRole('button', { name: '활발해요' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  for (let i = 0; i < 2; i += 1) {
    await dialog.getByRole('button', { name: '새잎', exact: true }).click();
    await dialog.getByRole('button', { name: '알 낳기' }).click();
    await dialog.getByRole('button', { name: '알 품기' }).click();
    await dialog.getByRole('button', { name: '알 품기' }).click();
    await dialog.getByRole('button', { name: '부화시키기' }).click();
    await expect(dialog.getByText('기념 도감 (1/3)', { exact: true })).toBeVisible();
    await expect(dialog.getByTestId('nest-reveal')).toBeVisible();
    await dialog.getByRole('button', { name: '둥지로' }).click();
  }
  await dialog.getByRole('button', { name: '닫기' }).click();
  await page.getByRole('button', { name: '호봉이의 둥지' }).click();
  await expect(dialog.getByText('새잎 · 모았어요', { exact: true })).toBeVisible();
  expect((await storedData(page))?.profile).toEqual(before);
  expect(errors).toEqual([]);
});

test('둥지: 쓰기 실패 뒤에도 알과 도감을 유지하고 다시 저장', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  const before = (await storedData(page))?.profile;
  await page.evaluate(() => {
    localStorage.setItem('hobong.prefs', JSON.stringify({ gameBest: 42 }));
    const original = Storage.prototype.setItem;
    window.addEventListener(
      'hobong-test-unblock',
      () => {
        Storage.prototype.setItem = original;
        localStorage.setItem('hobong.prefs', JSON.stringify({ gameBest: 77 }));
      },
      { once: true },
    );
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === 'hobong.prefs') throw new Error('write denied');
      original.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: '호봉이의 둥지' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이의 둥지' });
  await dialog.getByRole('button', { name: '새잎', exact: true }).click();
  await dialog.getByRole('button', { name: '알 낳기' }).click();
  await expect(dialog.getByRole('button', { name: '다시 저장' })).toBeVisible();
  await dialog.getByRole('button', { name: '알 품기' }).click();
  await dialog.getByRole('button', { name: '알 품기' }).click();
  await dialog.getByRole('button', { name: '부화시키기' }).click();
  await expect(dialog.getByText('기념 도감 (1/3)', { exact: true })).toBeVisible();
  await page.evaluate(() => {
    window.dispatchEvent(new Event('hobong-test-unblock'));
  });
  await dialog.getByRole('button', { name: '다시 저장' }).click();
  await expect(dialog.getByRole('button', { name: '다시 저장' })).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hobong.prefs') ?? '{}'));
  expect(saved.gameBest).toBe(77);
  expect(saved.nest.collection).toEqual(['leaf']);
  await page.reload();
  await page.getByRole('button', { name: '호봉이의 둥지' }).click();
  await expect(dialog.getByText('새잎 · 모았어요', { exact: true })).toBeVisible();
  expect((await storedData(page))?.profile).toEqual(before);
  expect(errors).toEqual([]);
});
