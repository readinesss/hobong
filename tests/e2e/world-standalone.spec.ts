import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { collectErrors, ROOT } from './helpers.ts';

const URL = pathToFileURL(join(ROOT, 'dist', 'hobong-world.html')).href;

test('독립 월드는 인사 기록을 읽지 않고 외부 요청 없이 시작한다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  const errors = collectErrors(page);
  await page.addInitScript(() => {
    const read = Storage.prototype.getItem;
    const write = Storage.prototype.setItem;
    const deny = (key: string) => {
      if (key === 'hobong.data' || key === 'hobong.life.v1')
        throw new Error('independent game accessed personnel storage');
    };
    Storage.prototype.getItem = function (key) {
      deny(key);
      return read.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      deny(key);
      return write.call(this, key, value);
    };
  });
  await page.goto(URL);
  await expect(page.getByRole('button', { name: /^탐험 지도/ })).toBeVisible();
  await page.getByRole('button', { name: '메뉴 ☰', exact: true }).click();
  await expect(page.getByLabel('집 꾸미기')).toBeEnabled();
  await page.getByLabel('집 꾸미기').selectOption('lantern');
  await page.getByText('호봉이 외형 가져오기', { exact: true }).click();
  await page.getByLabel('외형 파일 선택').setInputFiles({
    name: 'hobong-egg-v1.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"format":"hobong-appearance","version":99}'),
  });
  await expect(page.getByText('외형 파일을 읽지 못했어요. 지금 모습은 유지해요.')).toBeVisible();
  expect(
    requests.filter((url) => url !== URL && !url.startsWith('data:') && !url.startsWith('blob:')),
  ).toEqual([]);
  expect(errors).toEqual([]);
  expect(
    await page.evaluate(
      () =>
        performance
          .getEntriesByType('resource')
          .filter((r) => !r.name.startsWith('data:') && !r.name.startsWith('blob:')).length,
    ),
  ).toBe(0);
});
