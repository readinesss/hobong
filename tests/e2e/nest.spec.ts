import { expect, test } from '@playwright/test';
import { collectErrors, fixture, openApp, storedData } from './helpers.ts';

test('단일 동반자 모드: 이전 알과 가족은 숨기고 저장 정보는 보존한다', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  const before = (await storedData(page))?.profile;
  const id = 'a'.repeat(32);
  const legacy = {
    personality: 'curious',
    autonomous: false,
    egg: { theme: 'star', stage: 1 },
    collection: ['leaf'],
    traits: ['leaf:calm'],
    lineage: [
      { id, parent: null, generation: 1, theme: 'leaf', bodyTheme: 'leaf', inherited: 'calm' },
    ],
    familyProfiles: {
      [id]: { name: '솜이', style: 'INTJ', memories: [{ day: '2026-11-01', action: 'learn' }] },
    },
    featuredChild: id,
  };
  await page.evaluate(
    (nest) => localStorage.setItem('hobong.prefs', JSON.stringify({ nest })),
    legacy,
  );
  await page.reload();
  await expect(page.getByRole('region', { name: '함께 사는 가족' })).toHaveCount(0);
  await page.getByRole('button', { name: '호봉이의 둥지' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이의 둥지' });
  await expect(dialog.getByRole('img', { name: '둥지의 호봉이' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: '알 낳기' })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: '알 품기' })).toHaveCount(0);
  await expect(dialog.getByText('기념 도감', { exact: false })).toHaveCount(0);
  await dialog.getByRole('button', { name: '활발해요' }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hobong.prefs') ?? '{}'));
  expect(saved.nest).toEqual({ ...legacy, personality: 'lively' });
  expect((await storedData(page))?.profile).toEqual(before);
  expect(errors).toEqual([]);
});

test('둥지: 쓰기 실패 뒤에도 성격 설정을 유지하고 다시 저장', async ({ page }) => {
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
  await dialog.getByRole('button', { name: '활발해요' }).click();
  await expect(dialog.getByRole('button', { name: '다시 저장' })).toBeVisible();
  await page.evaluate(() => {
    window.dispatchEvent(new Event('hobong-test-unblock'));
  });
  await dialog.getByRole('button', { name: '다시 저장' }).click();
  await expect(dialog.getByRole('button', { name: '다시 저장' })).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hobong.prefs') ?? '{}'));
  expect(saved.gameBest).toBe(77);
  expect(saved.nest.personality).toBe('lively');
  await page.reload();
  await page.getByRole('button', { name: '호봉이의 둥지' }).click();
  await expect(dialog.getByRole('button', { name: '활발해요' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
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
  await dialog.getByRole('button', { name: '활발해요' }).click();
  await page.evaluate(() => window.dispatchEvent(new Event('hobong-test-unblock')));
  await dialog.getByRole('button', { name: '다시 저장' }).click();
  await expect(dialog.getByRole('button', { name: '활발해요' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(dialog.getByText('다른 탭의 기록과 달라요.', { exact: false })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hobong.prefs') ?? '{}'));
  expect(saved.nest.egg).toEqual({ theme: 'star', stage: 1 });
  expect(saved.nest.collection).toEqual(['star']);
});

test('둥지: 정적 픽셀 배경은 교감해도 바뀌지 않는다', async ({ page }) => {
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
  await dialog.getByRole('button', { name: '호봉이와 놀기' }).click();
  expect(await pixels()).toEqual(before);
  expect(errors).toEqual([]);
});

test('놀이 성향을 설정하면 홈과 생활 화면의 대사·일과가 달라지고 재방문에도 남는다', async ({
  page,
}) => {
  await openApp(page, {
    seed: fixture('backup-v7.json'),
    hash: 'home',
    time: '2026-11-26T09:00:00+09:00',
  });
  const status = page.locator('#status');
  const companion = page.getByRole('region', { name: '호봉이와 함께하는 생활' });
  await companion.getByText('호봉이의 놀이 성향', { exact: true }).click();
  await companion.getByLabel('호봉이의 놀이 유형').selectOption('INTJ');
  await expect(status.getByText('INTJ · 작은 일정표 정리')).toBeVisible();
  await expect(status.locator('.bubble')).toHaveText('곁에서 오늘의 작은 계획을 세워요.');
  await companion.getByLabel('호봉이의 놀이 유형').selectOption('ENFP');
  await expect(status.getByText('ENFP · 새로운 놀이 찾기')).toBeVisible();
  await expect(status.locator('.bubble')).toHaveText('같이 우리만의 이야기를 만들어요.');
  await companion.getByRole('button', { name: '오늘의 교감 남기기' }).click();
  await expect(companion.getByText('함께한 교감 1일', { exact: true })).toBeVisible();
  await companion.getByRole('button', { name: '오늘의 추억 보기' }).click();
  await expect(companion.getByLabel('앨범 종류')).toHaveValue('care');
  await expect(companion.locator('summary', { hasText: '호봉이와 나의 인생 앨범' })).toBeFocused();
  await expect(companion.getByText('함께한 교감 1일', { exact: true })).toBeVisible();
  await page.reload();
  await expect(companion.getByRole('button', { name: '오늘의 추억 보기' })).toBeVisible();
  await expect(status.getByText('ENFP · 새로운 놀이 찾기')).toBeVisible();
  await expect(companion.getByText('함께한 교감 1일', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '나의 생활 성장' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이와 나의 생활' });
  await expect(dialog.getByText('현재 일과: 새로운 놀이 찾기')).toBeVisible();
  await dialog.getByText('호봉이의 놀이 성향 · ENFP', { exact: true }).click();
  await dialog.getByLabel('호봉이의 놀이 유형').selectOption('');
  await expect(dialog.getByText('현재 일과:', { exact: false })).toHaveCount(0);
  await expect(dialog.getByText('오늘도 함께해요!', { exact: true })).toBeVisible();
});

test('홈 활동 선택 뒤 앨범 버튼으로 초점이 돌아오고 재방문에도 기록이 남는다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  const companion = page.getByRole('region', { name: '호봉이와 함께하는 생활' });
  await companion.getByText('오늘 다른 추억 남기기', { exact: true }).click();
  await companion.getByRole('button', { name: '함께 배우기' }).press('Enter');
  const album = companion.getByRole('button', { name: '오늘의 추억 보기' });
  await expect(album).toBeFocused();
  await expect(companion.getByText('함께한 교감 1일', { exact: true })).toBeVisible();
  await expect(companion.getByRole('button', { name: '함께 배우기' })).toHaveCount(0);
  await page.reload();
  await expect(album).toBeVisible();
  await expect(companion.getByText('함께한 교감 1일', { exact: true })).toBeVisible();
});
