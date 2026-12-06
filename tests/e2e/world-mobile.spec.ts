import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { fixture, openApp, tick } from './helpers.ts';

test('모바일은 입장 즉시 가로·세로 화면 전체를 게임으로 사용한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  const world = page.locator('[data-world-fullscreen]');
  const stick = page.getByRole('button', { name: '이동 조이스틱' });
  await expect(world).toHaveAttribute('data-world-fullscreen', 'true');
  await expect(page.getByLabel('월드 메뉴')).toBeHidden();
  async function viewport() {
    const rect = (await map.boundingBox())!;
    const size = page.viewportSize()!;
    expect(Math.abs(rect.x)).toBeLessThan(2);
    expect(Math.abs(rect.y)).toBeLessThan(2);
    expect(rect.width).toBeGreaterThanOrEqual(size.width - 2);
    expect(rect.height).toBeGreaterThanOrEqual(size.height - 2);
    for (const control of [stick, page.getByRole('button', { name: '비행 (F)', exact: true })]) {
      const box = (await control.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width + 1);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height + 1);
    }
  }
  await viewport();
  const b = (await stick.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.85, b.y + b.height / 2);
  await page.mouse.down();
  await tick(page, 650);
  await page.mouse.up();
  expect(Number(await map.getAttribute('data-ground-x'))).toBeGreaterThan(1.2);
  const stopped = await map.getAttribute('data-ground-x');
  await tick(page, 500);
  await expect(map).toHaveAttribute('data-ground-x', stopped!);
  await page.mouse.move(b.x + b.width * 0.85, b.y + b.height / 2);
  await page.mouse.down();
  await tick(page, 120);
  await page.setViewportSize({ width: 844, height: 390 });
  await tick(page, 150);
  const rotatedX = await map.getAttribute('data-ground-x');
  const rotatedY = await map.getAttribute('data-ground-y');
  await tick(page, 500);
  await expect(map).toHaveAttribute('data-ground-x', rotatedX!);
  await expect(map).toHaveAttribute('data-ground-y', rotatedY!);
  await page.mouse.up();
  await viewport();
  // A fresh physical pointer gesture after rotation must reach the flight control.
  const fly = page.getByRole('button', { name: '비행 (F)', exact: true });
  const flyBox = (await fly.boundingBox())!;
  await page.mouse.move(flyBox.x + flyBox.width / 2, flyBox.y + flyBox.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  await expect(map).toHaveAttribute('data-flight', 'true');
  for (const label of ['상승 (R)', '하강 (V)']) {
    const box = (await page.getByRole('button', { name: label, exact: true }).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(845);
    expect(box.y + box.height).toBeLessThanOrEqual(391);
  }
  await page.getByRole('button', { name: '착지 (F)', exact: true }).click();
  await expect(map).toHaveAttribute('data-flight', 'false');
});

test('메뉴로 생활 기능에 접근하고 닫으면 다시 몰입형 세계가 나온다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  await page.getByRole('button', { name: '메뉴 ☰', exact: true }).click();
  await page.getByRole('button', { name: '집 안으로 들어가기' }).click();
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  await expect(map).toHaveAttribute('data-indoors', 'true');
  await page.getByRole('button', { name: '집 밖으로 나가기' }).click();
  await page.getByRole('button', { name: '게임 계속' }).click();
  await expect(page.getByLabel('월드 메뉴')).toBeHidden();
  await expect(map).toHaveAttribute('data-indoors', 'false');
});

test('그래픽 프리셋은 조작 영역을 바꾸지 않고 렌더 해상도만 바꾼다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  const canvas = map.locator('canvas');
  await expect(canvas).toHaveAttribute('data-renderer', /^(webgl|canvas)$/);
  await page.getByRole('button', { name: '메뉴 ☰', exact: true }).click();
  const quality = page.getByLabel('그래픽 품질');
  await expect(quality).toHaveValue('auto');
  if ((await canvas.getAttribute('data-renderer')) === 'webgl') {
    await quality.selectOption('balanced');
    await expect(canvas).toHaveAttribute('data-quality', 'balanced');
    const before = await canvas.evaluate((element: HTMLCanvasElement) => element.width);
    const rect = await map.boundingBox();
    await quality.selectOption('low');
    await expect(canvas).toHaveAttribute('data-quality', 'low');
    await expect
      .poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.width))
      .toBeLessThan(before);
    expect(await map.boundingBox()).toEqual(rect);
    await quality.selectOption('high');
    await expect(canvas).toHaveAttribute('data-quality', 'high');
    await expect
      .poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.width))
      .toBe(before);
  }
  await page.getByRole('button', { name: '게임 계속' }).click();
  await expect(map).toHaveAttribute('data-flight', 'false');
});

test('RSI 운영 원본 고고도·그림자·모바일 회전', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  const canvas = map.locator('canvas');
  await expect(canvas).toHaveAttribute('data-renderer', 'webgl');
  await page.getByRole('button', { name: '메뉴 ☰', exact: true }).click();
  await page.getByLabel('그래픽 품질').selectOption('high');
  await page.getByRole('button', { name: '게임 계속' }).click();
  await expect(canvas).toHaveAttribute('data-quality', 'high');
  await expect(canvas).toHaveAttribute('data-static-shadows', 'active');
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5000));
  await page.screenshot({ path: testInfo.outputPath('ground-shadow.png') });
  await page.getByRole('button', { name: '비행 (F)', exact: true }).click();
  const up = page.getByRole('button', { name: '상승 (R)', exact: true });
  const box = (await up.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await tick(page, 3200);
  await page.screenshot({ path: testInfo.outputPath('cloud-layer.png') });
  await tick(page, 4800);
  await page.mouse.up();
  await tick(page, 160);
  await expect(map).toHaveAttribute('data-altitude', '40');
  await expect(canvas).toHaveAttribute('data-atmosphere', 'clouds');
  await expect(canvas).toHaveAttribute('data-cloud-draw', 'active');
  if (process.env.RSI_ANALYTIC === '1') {
    await expect(canvas).toHaveAttribute('data-cloud-volume', 'analytic');
    await expect(canvas).toHaveAttribute('data-sky-mode', 'world');
  }
  await expect(canvas).toHaveAttribute('data-static-shadows', 'off');
  await expect(canvas).toHaveClass(/aboveClouds/);
  await page.screenshot({ path: testInfo.outputPath('above-clouds.png') });
  if (testInfo.project.name === 'mobile') {
    await page.setViewportSize({ width: 844, height: 390 });
    await tick(page, 200);
    await expect(map).toHaveAttribute('data-altitude', '40');
    const rect = (await map.boundingBox())!;
    expect(rect.width).toBeGreaterThanOrEqual(842);
    expect(rect.height).toBeGreaterThanOrEqual(388);
    await page.screenshot({ path: testInfo.outputPath('landscape-flight.png') });
  }
  const ok = await canvas.evaluate((element: HTMLCanvasElement) => {
    const gl = element.getContext('webgl');
    return !!gl && !gl.isContextLost() && gl.getError() === gl.NO_ERROR;
  });
  expect(ok).toBe(true);
  await page.getByRole('button', { name: '착지 (F)', exact: true }).click();
  await expect(map).toHaveAttribute('data-flight', 'false');
  await expect(map).toHaveAttribute('data-altitude', '0');
});

test('RSI 운영 원본 날갯짓과 활공 프레임', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'desktop close-up capture only');
  test.setTimeout(150_000);
  const seed = JSON.parse(fixture('backup-v7.json'));
  seed.data.settings.reduceMotion = false;
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openApp(page, { seed: JSON.stringify(seed), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  const canvas = map.locator('canvas');
  await expect(canvas).toHaveAttribute('data-renderer', 'webgl');
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5000));
  await page.getByRole('button', { name: '메뉴 ☰', exact: true }).click();
  await page.getByRole('button', { name: '호봉이 가까이 보기', exact: true }).click();
  await page.getByRole('button', { name: '게임 계속' }).click();
  await map.press('f');
  await expect(map).toHaveAttribute('data-flight', 'true');
  await tick(page, 1000);
  const phase = await page.evaluate(() => performance.now() % 4800);
  await tick(page, (500 - phase + 4800) % 4800);
  await page.screenshot({ path: testInfo.outputPath('wingbeat.png') });
  await tick(page, 2500);
  await page.screenshot({ path: testInfo.outputPath('glide.png') });
  await map.press('f');
  await expect(map).toHaveAttribute('data-flight', 'false');
});

test('RSI 실제 프레임 제출과 고고도 장면 비교', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  // Instrument only the diagnostic browser. The production app and save data remain unchanged.
  await page.addInitScript(() => {
    const nativeNow = performance.now.bind(performance);
    const state = { active: false, marks: [] as number[] };
    const globals = window as typeof window & {
      __rsiCapture?: typeof state;
    };
    globals.__rsiCapture = state;
    const proto = WebGLRenderingContext.prototype;
    const bind = proto.bindFramebuffer;
    const clear = proto.clear;
    const draw = proto.drawArrays;
    const offscreen = new WeakMap<WebGLRenderingContext, boolean>();
    const pending = new WeakMap<WebGLRenderingContext, boolean>();
    proto.bindFramebuffer = function (target, framebuffer) {
      bind.call(this, target, framebuffer);
      offscreen.set(this, framebuffer !== null);
    };
    proto.clear = function (mask) {
      clear.call(this, mask);
      if (!offscreen.get(this) && (mask & this.COLOR_BUFFER_BIT) && (mask & this.DEPTH_BUFFER_BIT))
        pending.set(this, true);
    };
    proto.drawArrays = function (mode, first, count) {
      draw.call(this, mode, first, count);
      if (!pending.get(this) || offscreen.get(this) || count === 0) return;
      pending.set(this, false);
      if (state.active && this.canvas instanceof HTMLCanvasElement &&
          this.canvas.dataset.renderer === 'webgl') state.marks.push(nativeNow());
    };
  });
  const seed = JSON.parse(fixture('backup-v7.json'));
  seed.data.settings.reduceMotion = false;
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openApp(page, { seed: JSON.stringify(seed), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  const canvas = map.locator('canvas');
  await expect(canvas).toHaveAttribute('data-renderer', 'webgl');
  await page.getByRole('button', { name: '메뉴 ☰', exact: true }).click();
  await page.getByLabel('그래픽 품질').selectOption('high');
  await page.getByRole('button', { name: '게임 계속' }).click();
  await page.getByRole('button', { name: '비행 (F)', exact: true }).click();
  const up = page.getByRole('button', { name: '상승 (R)', exact: true });
  const box = (await up.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await tick(page, 8000);
  await page.mouse.up();
  await expect(map).toHaveAttribute('data-altitude', '40');
  await expect(canvas).toHaveAttribute('data-cloud-volume', 'analytic');
  await page.clock.resume();
  const samples: { frames: number; fps: number; p95: number; intervals: number[] }[] = [];
  for (let repeat = 0; repeat < 3; repeat += 1) {
    await page.evaluate(() => {
      const state = (window as typeof window & { __rsiCapture: { active: boolean; marks: number[] } }).__rsiCapture;
      state.marks.length = 0;
      state.active = true;
    });
    await page.waitForTimeout(6000);
    const marks = await page.evaluate(() => {
      const state = (window as typeof window & { __rsiCapture: { active: boolean; marks: number[] } }).__rsiCapture;
      state.active = false;
      return state.marks.slice();
    });
    const intervals = marks.slice(1).map((mark, i) => mark - marks[i]!);
    expect(intervals.length).toBeGreaterThan(0);
    const sorted = [...intervals].sort((a,b) => a-b);
    const total = intervals.reduce((sum, v) => sum + v, 0);
    samples.push({
      frames: intervals.length,
      fps: intervals.length * 1000 / total,
      p95: sorted[Math.ceil(sorted.length * 0.95)-1]!,
      intervals,
    });
  }
  await page.screenshot({ path: testInfo.outputPath('airborne-realtime.png') });
  writeFileSync(testInfo.outputPath('submitted-frames.json'), JSON.stringify({
    metric: 'actual main-frame WebGL draw submission intervals; not presented/display FPS',
    project: testInfo.project.name,
    samples,
  }, null, 2));
  const valid = await canvas.evaluate((element: HTMLCanvasElement) => {
    const gl = element.getContext('webgl');
    return !!gl && !gl.isContextLost() && gl.getError() === gl.NO_ERROR;
  });
  expect(valid).toBe(true);
});
