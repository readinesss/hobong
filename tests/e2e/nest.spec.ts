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
    await expect(dialog.getByText('이어받은 성격: 활발해요')).toBeVisible();
    await expect(dialog.getByText('성격 계승 도감 (1/9)')).toBeVisible();
    await expect(dialog.getByRole('img', { name: '새로 태어난 솜봉이' })).toBeVisible();
    await dialog.getByRole('button', { name: '둥지로' }).click();
  }
  await expect(dialog.getByText('개체별 계보 (2/100)')).toBeVisible();
  await dialog.getByRole('button', { name: '닫기' }).click();
  await expect(
    page.locator('#status').getByRole('region', { name: '함께 사는 가족' }),
  ).toBeVisible();
  await expect(page.locator('#status').getByRole('img', { name: '새잎 가족 솜봉이' })).toHaveCount(
    2,
  );
  const family = page.locator('#status').getByRole('region', { name: '함께 사는 가족' });
  await family.getByLabel('홈에서 함께할 가족').selectOption({ index: 1 });
  await family.getByLabel('가족 이름').fill('솜이');
  await family.getByLabel('가족 이름').press('Tab');
  await family.getByLabel('가족의 시작 성향').selectOption('INTJ');
  await family.getByRole('button', { name: '가족 학습' }).click();
  await expect(family.getByText('가족 성향: INTJ · 교감 1일')).toBeVisible();
  await family.getByRole('button', { name: '가족 놀이' }).click();
  await expect(family.getByText('가족 성향: INTJ · 교감 1일')).toBeVisible();
  await page.reload();
  await expect(family.getByLabel('가족 이름')).toHaveValue('솜이');
  await expect(family.getByText('가족 성향: INTJ · 교감 1일')).toBeVisible();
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

test('둥지: 같은 항목의 외부 변경을 덮지 않는다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  await page.evaluate(() => {
    localStorage.removeItem('hobong.prefs');
    const original = Storage.prototype.setItem;
    window.addEventListener(
      'hobong-test-unblock',
      () => {
        Storage.prototype.setItem = original;
        localStorage.setItem(
          'hobong.prefs',
          JSON.stringify({
            nest: {
              personality: 'curious',
              autonomous: false,
              egg: { theme: 'star', stage: 1 },
              collection: ['star'],
            },
          }),
        );
        window.dispatchEvent(new StorageEvent('storage', { key: 'hobong.prefs' }));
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
  await page.evaluate(() => window.dispatchEvent(new Event('hobong-test-unblock')));
  await dialog.getByRole('button', { name: '다시 저장' }).click();
  await expect(dialog.getByText('새잎의 알 · 0/2', { exact: true })).toBeVisible();
  await expect(dialog.getByText('다른 탭의 기록과 달라요.', { exact: false })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hobong.prefs') ?? '{}'));
  expect(saved.nest.egg).toEqual({ theme: 'star', stage: 1 });
  expect(saved.nest.collection).toEqual(['star']);
});

test('둥지: 정적 픽셀 배경은 알을 품어도 바뀌지 않는다', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  await page.getByRole('button', { name: '호봉이의 둥지' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이의 둥지' });
  const room = dialog.locator('canvas.room');
  await expect(room).toBeVisible();
  const pixels = () =>
    room.evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('2D canvas unavailable');
      return Array.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
    });
  const before = await pixels();
  expect(new Set(before).size).toBeGreaterThan(8);
  await dialog.getByRole('button', { name: '알 낳기' }).click();
  await dialog.getByRole('button', { name: '알 품기' }).click();
  expect(await pixels()).toEqual(before);
  expect(errors).toEqual([]);
});

test('놀이 성향을 설정하면 홈과 생활 화면의 대사·일과가 달라지고 재방문에도 남는다', async ({
  page,
}) => {
  await openApp(page, {
    seed: fixture('backup-v7.json'),
    hash: 'home',
    time: '2026-12-04T09:00:00+09:00',
  });
  const status = page.locator('#status');
  await status.getByText('호봉이의 놀이 성향', { exact: true }).click();
  await status.getByLabel('호봉이의 놀이 유형').selectOption('INTJ');
  await expect(status.getByText('INTJ · 작은 일정표 정리')).toBeVisible();
  await expect(status.locator('.bubble')).toHaveText('곁에서 오늘의 작은 계획을 세워요.');
  await status.getByLabel('호봉이의 놀이 유형').selectOption('ENFP');
  await expect(status.getByText('ENFP · 새로운 놀이 찾기')).toBeVisible();
  await expect(status.locator('.bubble')).toHaveText('같이 우리만의 이야기를 만들어요.');
  await page.reload();
  await expect(status.getByText('ENFP · 새로운 놀이 찾기')).toBeVisible();
  await page.getByRole('button', { name: '나의 생활 성장' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이와 나의 생활' });
  await expect(dialog.getByText('현재 일과: 새로운 놀이 찾기')).toBeVisible();
  await dialog.getByText('호봉이의 놀이 성향 · ENFP', { exact: true }).click();
  await dialog.getByLabel('호봉이의 놀이 유형').selectOption('');
  await expect(dialog.getByText('현재 일과:', { exact: false })).toHaveCount(0);
  await expect(dialog.getByText('오늘도 함께해요!', { exact: true })).toBeVisible();
});
