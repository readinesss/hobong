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
    const remove = Storage.prototype.removeItem;
    const attempts: string[] = [];
    Object.defineProperty(window, '__personnelAccess', { value: attempts });
    const deny = (key: string) => {
      if (key === 'hobong.data' || key === 'hobong.life.v1') {
        attempts.push(key);
        throw new Error('independent game accessed personnel storage');
      }
    };
    Storage.prototype.getItem = function (key) {
      deny(key);
      return read.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      deny(key);
      return write.call(this, key, value);
    };
    Storage.prototype.removeItem = function (key) {
      deny(key);
      return remove.call(this, key);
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
  await page.getByLabel('외형 파일 선택').setInputFiles({
    name: 'hobong-egg-v1.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'hobong-appearance',
        version: 1,
        appearance: {
          form: 'bird',
          body: 'baekho',
          crest: 'red',
          plume: 'blue',
          pin: 'none',
          chest: 'none',
          cheek: false,
          prop: 'none',
        },
      }),
    ),
  });
  await expect(page.getByText('이 여행의 호봉이 외형을 바꿨어요.')).toBeVisible();
  expect(
    requests.filter((url) => url !== URL && !url.startsWith('data:') && !url.startsWith('blob:')),
  ).toEqual([]);
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => Reflect.get(window, '__personnelAccess'))).toEqual([]);
  expect(
    await page.evaluate(
      () =>
        performance
          .getEntriesByType('resource')
          .filter((r) => !r.name.startsWith('data:') && !r.name.startsWith('blob:')).length,
    ),
  ).toBe(0);
});

test('독립 파일에서도 여정 적용, 재시작, 되돌리기가 보존된다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(URL);
  async function menu() {
    await page.getByRole('button', { name: '메뉴 ☰', exact: true }).click();
    await expect(page.getByLabel('집 꾸미기')).toBeEnabled();
    await page.getByText('여정 파일 옮기기', { exact: true }).click();
  }
  await menu();
  await page.getByLabel('집 꾸미기').selectOption('lantern');
  await expect(page.getByLabel('집 꾸미기')).toHaveValue('lantern');
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem('hobong.world.v1') ?? '{}').life?.decoration,
      ),
    )
    .toBe('lantern');
  await page.getByLabel('여정 파일 불러오기').setInputFiles({
    name: 'hobong-journey-v1.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'hobong-journey',
        version: 1,
        postcards: ['home', 'garden'],
        scenery: ['garden:spring'],
        life: { garden: 'sprout', decoration: 'books', greeted: true, fish: ['silver'] },
      }),
    ),
  });
  await expect(page.getByText('엽서 0/7', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '이 여정 적용' }).click();
  await expect(page.getByText('파일의 여정을 적용했어요.')).toBeVisible();
  await expect(page.getByText('엽서 2/7', { exact: true })).toBeVisible();
  await expect(page.getByLabel('집 꾸미기')).toHaveValue('books');
  await page.reload();
  await menu();
  await expect(page.getByText('엽서 2/7', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '불러오기 전 여정으로 되돌리기' }).click();
  await expect(page.getByText('엽서 0/7', { exact: true })).toBeVisible();
  await expect(page.getByLabel('집 꾸미기')).toHaveValue('lantern');
});
