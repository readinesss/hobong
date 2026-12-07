import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { closeDialogs, collectErrors, makeSeedV7, openApp, tick } from './helpers.ts';

/**
 * 외형 계약 v1(docs/world W0-05, WD-003): 앱은 외형 DTO 만 `hobong.appearance.v1` 에 쓰고,
 * 설정의 꾸미기 창에서 같은 내용을 외형 파일로 내보낸다. 내 정보는 담기지 않는다. 모두 지우면 함께 지워진다.
 */
const KEY = 'hobong.appearance.v1';

test('외형 DTO 를 저장 키에 쓰고 외형 파일로 내보내며, 모두 지우면 함께 지운다', async ({
  page,
}) => {
  const errors = collectErrors(page);
  const requests: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) requests.push(r.url());
  });
  await openApp(page, { seed: makeSeedV7({ rank: '7', step: 8 }), hash: 'settings' });
  await closeDialogs(page);
  await tick(page, 500);

  const stored = await page.evaluate((key) => localStorage.getItem(key), KEY);
  expect(stored).not.toBeNull();
  const dto = JSON.parse(stored ?? '{}') as { format: string; version: number; appearance: object };
  expect(dto.format).toBe('hobong-appearance');
  expect(dto.version).toBe(2);
  expect(Object.keys(dto.appearance).sort()).toEqual([
    'body',
    'cheek',
    'chest',
    'crest',
    'form',
    'glasses',
    'pin',
    'plume',
    'prop',
  ]);
  // 내 정보(호봉·직급·닉네임·날짜)는 없다: 숫자는 version 의 1 하나뿐이다
  expect(stored?.match(/\d/g)).toEqual(['2']);

  const win = page.locator('#set-look');
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    win.getByRole('button', { name: '외형 파일 내보내기' }).click(),
  ]);
  expect(file.suggestedFilename()).toBe('hobong-egg-v1.json');
  expect(readFileSync(await file.path(), 'utf8')).toBe(stored);

  // 모두 지우기 → 외형 키도 사라진다
  await page.getByRole('button', { name: /모두 지우고 처음부터/ }).click();
  const confirm = page.getByRole('dialog', { name: '모두 지우기' });
  await confirm.getByRole('button', { name: '모두 지우기' }).click();
  await tick(page, 500);
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBeNull();
  expect(errors).toEqual([]);
  expect(requests).toEqual([]);
});
