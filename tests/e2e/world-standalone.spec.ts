import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pathToFileURL } from 'node:url';
import { collectErrors, fixture, ROOT } from './helpers.ts';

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

test('같은 웹 출처의 앱과 독립 월드에서 여정을 공유하고 인사 기록은 유지한다', async ({
  page,
  context,
}) => {
  const app = readFileSync(join(ROOT, 'dist', 'index.html'));
  const world = readFileSync(join(ROOT, 'dist', 'world.html'));
  const server = createServer((request, response) => {
    const path = request.url?.split('?')[0];
    if (path === '/seed.html') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><title>Test fixture</title>');
      return;
    }
    if (path !== '/index.html' && path !== '/world.html') {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(path === '/index.html' ? app : world);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const independent = await context.newPage();
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await independent.emulateMedia({ reducedMotion: 'reduce' });
    // Seed before the app starts, and fix the visit date. The old fixture deliberately
    // triggers the return dialog; close it as a real returning user would.
    await page.clock.install({ time: new Date('2026-12-05T10:30:00+09:00') });
    await page.goto(origin + '/seed.html');
    await page.evaluate(
      (seed) => localStorage.setItem('hobong.data', seed),
      fixture('backup-v7.json'),
    );
    await page.goto(origin + '/index.html#home');
    const welcome = page.getByRole('dialog', { name: '다시 만나서 반가워요' });
    await expect(welcome).toBeVisible();
    await welcome.getByRole('button', { name: '확인', exact: true }).click();
    await expect(welcome).toBeHidden();
    await independent.goto(origin + '/world.html');
    const rig = independent.locator('canvas');
    await expect(rig).toHaveAttribute('data-renderer', /^(webgl|canvas)$/);
    const webgl = (await rig.getAttribute('data-renderer')) === 'webgl';
    const glasses = page.getByRole('button', { name: '안경 벗기', exact: true });
    if (webgl) await expect(rig).toHaveAttribute('data-rig-glasses', 'true');
    await glasses.click();
    if (webgl) await expect(rig).toHaveAttribute('data-rig-glasses', 'false');
    await page.getByRole('button', { name: '안경 다시 쓰기', exact: true }).click();
    if (webgl) await expect(rig).toHaveAttribute('data-rig-glasses', 'true');
    await page.getByRole('button', { name: '호봉월드 입장' }).click();
    await page.getByRole('button', { name: '메뉴 ☰', exact: true }).click();
    await expect(page.getByLabel('집 꾸미기')).toBeEnabled();
    await page.getByLabel('집 꾸미기').selectOption('lantern');
    await expect
      .poll(() =>
        page.evaluate(
          () => JSON.parse(localStorage.getItem('hobong.world.v1') ?? '{}').life?.decoration,
        ),
      )
      .toBe('lantern');
    const profile = await page.evaluate(
      () => JSON.parse(localStorage.getItem('hobong.data')!).data.profile,
    );
    const appearance = await page.evaluate(() => localStorage.getItem('hobong.appearance.v1'));
    expect(appearance).not.toBeNull();

    await independent.goto(origin + '/world.html');
    await independent.getByRole('button', { name: '메뉴 ☰', exact: true }).click();
    await expect(independent.getByLabel('집 꾸미기')).toHaveValue('lantern');
    await independent.getByLabel('집 꾸미기').selectOption('books');
    await expect
      .poll(() =>
        independent.evaluate(
          () => JSON.parse(localStorage.getItem('hobong.world.v1') ?? '{}').life?.decoration,
        ),
      )
      .toBe('books');
    await expect(page.getByLabel('집 꾸미기')).toHaveValue('books');
    expect(
      await page.evaluate(() => JSON.parse(localStorage.getItem('hobong.data')!).data.profile),
    ).toEqual(profile);
    expect(await page.evaluate(() => localStorage.getItem('hobong.appearance.v1'))).toBe(
      appearance,
    );
  } finally {
    await independent.close();
    await page.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('독립 월드 외형 파일 안경 착용과 해제를 실제 3D 장비로 반영한다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(URL);
  await page.getByRole('button', { name: '메뉴 ☰', exact: true }).click();
  await page.getByText('호봉이 외형 가져오기', { exact: true }).click();
  const canvas = page.locator('canvas[data-renderer="webgl"]');
  test.skip((await canvas.count()) === 0, 'WebGL unavailable');
  const base = {
    form: 'bird',
    body: 'sunny',
    crest: 'red',
    plume: 'blue',
    pin: 'none',
    chest: 'none',
    cheek: false,
    prop: 'none',
  };
  async function importLook(worn: boolean) {
    await page.getByLabel('외형 파일 선택').setInputFiles({
      name: 'hobong-egg-v1.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          format: 'hobong-appearance',
          version: worn ? 2 : 1,
          appearance: { ...base, ...(worn ? { glasses: true } : {}) },
        }),
      ),
    });
    await expect(page.getByText('이 여행의 호봉이 외형을 바꿨어요.')).toBeVisible();
  }
  // The independent bird also wears its default lanyard. Check glasses separately.
  await importLook(false);
  await expect(canvas).toHaveAttribute('data-rig-glasses', 'false');
  await expect(canvas).toHaveAttribute('data-rig-accessories', '1');
  await importLook(true);
  await expect(canvas).toHaveAttribute('data-rig-glasses', 'true');
  await expect(canvas).toHaveAttribute('data-rig-accessories', '2');
  await importLook(false);
  await expect(canvas).toHaveAttribute('data-rig-glasses', 'false');
  await expect(canvas).toHaveAttribute('data-rig-accessories', '1');
});

for (const mode of ['manual', 'device'] as const) {
  test(`온라인 날씨는 명시적 요청 뒤에만 지역 좌표를 보내고 끌 수 있다 (${mode})`, async ({
    page,
    context,
  }) => {
    // Isolate each consent path so the second consent is not starved by the first WebGL scene.
    test.setTimeout(60_000);
    const html = readFileSync(join(ROOT, 'dist', 'world-online.html'));
    const server = createServer((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(html);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
    try {
      await context.grantPermissions(['geolocation'], { origin });
      await context.setGeolocation({ latitude: 37.123456, longitude: 127.123456 });
      const requests: string[] = [];
      await page.route('https://api.open-meteo.com/**', async (route) => {
        requests.push(route.request().url());
        await route.fulfill({
          json: {
            current: { weather_code: 71, temperature_2m: -2, cloud_cover: 98, is_day: 1 },
          },
          headers: { 'access-control-allow-origin': '*' },
        });
      });
      await page.goto(origin);
      const connect = page.getByRole('button', { name: '현지 날씨 연결', exact: true });
      await expect(connect).toBeVisible();
      expect(requests).toEqual([]);
      await connect.click();
      const panel = page.getByRole('region', { name: '플레이 지역 및 위치정보 설정' });
      await expect(panel).toBeVisible();
      expect(requests).toEqual([]);
      if (mode === 'manual') {
        await panel.getByLabel('플레이 지역', { exact: true }).selectOption('jeju');
      } else {
        await panel.getByRole('button', { name: '위치 사용 허용' }).click();
        await expect(panel.getByRole('button', { name: '추천 지역 적용' })).toBeVisible();
      }
      expect(requests).toEqual([]);
      await panel.getByRole('checkbox', { name: '실시간 날씨 연동 (선택)' }).check();
      const apply = mode === 'manual' ? '선택한 지역으로 플레이' : '추천 지역 적용';
      await panel.getByRole('button', { name: apply }).click();
      await page.getByRole('button', { name: '게임 계속' }).click();
      await expect(page.getByRole('button', { name: '눈 · -2°C' })).toBeVisible();
      const canvas = page.getByRole('button', { name: /^탐험 지도/ }).locator('canvas');
      await expect(canvas).toHaveAttribute('data-renderer', /^(webgl|canvas)$/);
      const veil = page.locator('.weather-veil');
      await expect(veil).toHaveAttribute('data-weather', 'snow');
      const webgl = (await canvas.getAttribute('data-renderer')) === 'webgl';
      if (webgl) {
        await expect
          .poll(async () => Number(await canvas.getAttribute('data-precipitation')))
          .toBeGreaterThan(0);
        await expect(veil).toBeHidden();
      } else {
        await expect(veil).toBeVisible();
      }
      expect(requests).toHaveLength(1);
      const query = new globalThis.URL(requests[0]!).searchParams;
      expect(query.get('latitude')).toBe(mode === 'manual' ? '33.50' : '37.27');
      expect(query.get('longitude')).toBe(mode === 'manual' ? '126.53' : '127.01');
      expect(query.get('current')).toContain('wind_direction_10m');
      const region = mode === 'manual' ? 'jeju' : 'gyeonggi';
      const savedRegion = () =>
        page.evaluate(() => JSON.parse(localStorage.getItem('hobong.world.region.v1')!));
      expect(await savedRegion()).toMatchObject({ version: 1, region, weather: true });
      if (mode === 'device') expect(await savedRegion()).toMatchObject({ mode: 'device' });
      await page.getByRole('button', { name: '연동 끄기' }).click();
      await expect(connect).toBeVisible();
      await expect(veil).toHaveCount(0);
      if (webgl) await expect(canvas).toHaveAttribute('data-precipitation', '0');
      expect(await savedRegion()).toMatchObject({ version: 1, region, weather: false });
      await page.reload();
      await expect(connect).toBeVisible();
      expect(requests).toHaveLength(1);
      await connect.click();
      await expect(panel).toBeVisible();
      expect(requests).toHaveLength(1);
    } finally {
      await page.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
}
