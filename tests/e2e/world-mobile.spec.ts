import { expect, test } from '@playwright/test';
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
  // Confirm the actual layout has rotated; the browser may deliver resize asynchronously.
  await expect
    .poll(async () => {
      const rect = await map.boundingBox();
      return !!rect && rect.width > rect.height;
    })
    .toBe(true);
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
  for (const control of [page.getByRole('slider', { name: '목표 고도' })]) {
    const box = (await control.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(845);
    expect(box.y + box.height).toBeLessThanOrEqual(391);
  }
  await page.getByRole('button', { name: '착지 (F)', exact: true }).click();
  await expect(map).toHaveAttribute('data-landing', 'true');
  await tick(page, 15000);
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
      .toBeGreaterThanOrEqual(before);
    expect(await map.boundingBox()).toEqual(rect);
    await quality.selectOption('balanced');
    await expect(canvas).toHaveAttribute('data-quality', 'balanced');
    await expect
      .poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.width))
      .toBe(before);
  }
  await page.getByRole('button', { name: '게임 계속' }).click();
  await expect(map).toHaveAttribute('data-flight', 'false');
});

test('모바일 고도 슬라이더로 80m에 도달하고 가로 회전 뒤에도 착지한다', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  const canvas = map.locator('canvas');
  await expect(canvas).toHaveAttribute('data-renderer', /^(webgl|canvas)$/);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5000));
  await page.getByRole('button', { name: '비행 (F)', exact: true }).click();
  const slider = page.getByRole('slider', { name: '목표 고도' });
  await slider.press('End');
  await tick(page, 14000);
  await tick(page, 160);
  await expect(map).toHaveAttribute('data-altitude', '80');
  await page.setViewportSize({ width: 844, height: 390 });
  await tick(page, 200);
  await expect(map).toHaveAttribute('data-altitude', '80');
  const rect = (await map.boundingBox())!;
  expect(rect.width).toBeGreaterThanOrEqual(842);
  expect(rect.height).toBeGreaterThanOrEqual(388);
  await page.getByRole('button', { name: '착지 (F)', exact: true }).click();
  await expect(map).toHaveAttribute('data-landing', 'true');
  await tick(page, 15000);
  await expect(map).toHaveAttribute('data-flight', 'false');
  await expect(map).toHaveAttribute('data-altitude', '0');
});

test('수평 유지로 상승을 멈추고 비행 자세계가 실제 고도 변화를 표시한다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5000));
  await page.getByRole('button', { name: '비행 (F)', exact: true }).click();
  const slider = page.getByRole('slider', { name: '목표 고도' });
  const gauge = page.getByTestId('flight-attitude');
  const hold = page.getByRole('button', { name: '수평 유지', exact: true });
  await slider.press('End');
  await tick(page, 600);
  await expect(gauge).toHaveAttribute('data-rate', '6');
  await hold.click();
  const altitude = Number(await map.getAttribute('data-altitude'));
  await tick(page, 800);
  await expect(hold).toHaveAttribute('aria-pressed', 'true');
  await expect(gauge).toHaveAttribute('data-rate', '0');
  expect(Number(await map.getAttribute('data-altitude'))).toBeCloseTo(altitude);
  await map.focus();
  await page.keyboard.down('r');
  await tick(page, 400);
  await expect(gauge).toHaveAttribute('data-rate', '6');
  await page.keyboard.up('r');
  await tick(page, 200);
  await expect(gauge).toHaveAttribute('data-rate', '0');
  const raised = Number(await map.getAttribute('data-altitude'));
  expect(raised).toBeGreaterThan(altitude);
  await tick(page, 500);
  expect(Number(await map.getAttribute('data-altitude'))).toBeCloseTo(raised);
  await page.setViewportSize({ width: 844, height: 390 });
  await tick(page, 200);
  await expect(gauge).toBeVisible();
  await expect(hold).toBeVisible();
  await page.getByRole('button', { name: '착지 (F)', exact: true }).click();
  await tick(page, 6000);
  await expect(gauge).toBeHidden();
});

test('모바일 지면 탭은 경로를 따라 이동하고 핀치는 이동 없이 확대한다', async ({
  page,
  browserName,
}, testInfo) => {
  test.skip(!testInfo.project.use.hasTouch, 'touch device required');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 844, height: 390 });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world', settle: 1800 });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  const canvas = map.locator('canvas');
  await expect(canvas).toHaveAttribute('data-renderer', /^(webgl|canvas)$/);
  test.skip((await canvas.getAttribute('data-renderer')) !== 'webgl', 'WebGL unavailable');
  await expect(map).toHaveAttribute('data-camera-distance', /[0-9]/);
  const start = await map.evaluate((element) => ({
    x: Number(element.dataset.worldX),
    y: Number(element.dataset.worldY),
  }));
  const tap = await map.evaluate((element, start) => {
    const canvas = element.querySelector('canvas')!;
    const rect = canvas.getBoundingClientRect();
    const aspect = canvas.width / canvas.height;
    const width = Math.min(rect.width, rect.height * aspect);
    const height = width / aspect;
    const yaw = Number(element.dataset.cameraAngle);
    const distance = Number(element.dataset.cameraDistance);
    const pitch = 0.64;
    // Project neighboring walkable tiles with the actual rendered camera distance.
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      const z = -0.17;
      const forward = dx * Math.sin(yaw) + dy * Math.cos(yaw);
      const right = dx * Math.cos(yaw) - dy * Math.sin(yaw);
      const up = z * Math.cos(pitch) - forward * Math.sin(pitch);
      const depth = distance - forward * Math.cos(pitch) - z * Math.sin(pitch);
      if (depth <= 0.1) continue;
      const x = rect.left + rect.width / 2 + (right * 0.9 * width) / (aspect * depth);
      const y = rect.top + rect.height / 2 - (up * 0.9 * height) / depth;
      if (document.elementFromPoint(x, y) === canvas)
        return { x, y, goalX: start.x + dx, goalY: start.y + dy };
    }
    return null;
  }, start);
  expect(tap).not.toBeNull();
  await page.touchscreen.tap(tap!.x, tap!.y);
  const mark = map.locator('[data-destination-x]');
  await expect(mark).toBeVisible();
  expect(Number(await mark.getAttribute('data-destination-x'))).toBeCloseTo(tap!.goalX, 0);
  expect(Number(await mark.getAttribute('data-destination-y'))).toBeCloseTo(tap!.goalY, 0);
  await tick(page, 1600);
  await expect(mark).toHaveCount(0);
  await expect(map).toHaveAttribute('data-world-x', String(tap!.goalX));
  await expect(map).toHaveAttribute('data-world-y', String(tap!.goalY));
  // Chromium's touch protocol exercises a real simultaneous two-finger gesture.
  if (browserName !== 'chromium') return;
  const session = await page.context().newCDPSession(page);
  const points = (span: number) => [
    { x: 422 - span, y: 185, id: 1 },
    { x: 422 + span, y: 185, id: 2 },
  ];
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(40) });
  await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(85) });
  await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(130) });
  await expect(map).toHaveAttribute('data-camera-zoom', '3.2');
  await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(112) });
  const currentZoom = async () => Number(await map.getAttribute('data-camera-zoom'));
  await expect.poll(currentZoom).toBeLessThan(3.2);
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await tick(page, 800);
  expect(Number(await map.getAttribute('data-camera-zoom'))).toBeGreaterThan(1.5);
  await expect(map).toHaveAttribute('data-world-x', String(tap!.goalX));
  await expect(map).toHaveAttribute('data-world-y', String(tap!.goalY));
  await session.detach();
});

test('실제 발자국과 수직 비행운이 생기고 착지 후 비행운이 사라진다', async ({ page }) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 844, height: 390 });
  const seed = JSON.parse(fixture('backup-v7.json'));
  seed.data.settings.reduceMotion = false;
  await openApp(page, { seed: JSON.stringify(seed), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  const canvas = map.locator('canvas');
  await expect(canvas).toHaveAttribute('data-renderer', /^(webgl|canvas)$/);
  test.skip((await canvas.getAttribute('data-renderer')) !== 'webgl', 'WebGL unavailable');
  const count = async (name: string) => Number(await canvas.getAttribute(name));
  await map.focus();
  await page.keyboard.down('ArrowRight');
  await tick(page, 1400);
  await page.keyboard.up('ArrowRight');
  await expect.poll(() => count('data-footprints')).toBeGreaterThan(0);
  await map.press('f');
  await page.keyboard.down('r');
  await tick(page, 1000);
  await page.keyboard.up('r');
  await expect.poll(() => count('data-flight-trail')).toBeGreaterThan(0);
  await expect(canvas).toHaveAttribute('data-rig-clip', /^(fly|takeoff)$/);
  await expect(canvas).toHaveAttribute('data-foot-contact', '0.000');
  await expect(canvas).toHaveAttribute('data-render-clearance', /^\d+\.\d{3}$/);
  await expect.poll(() => count('data-render-clearance')).toBeGreaterThan(0.45);
  await map.press('f');
  await expect(map).toHaveAttribute('data-landing', 'true');
  await tick(page, 3000);
  await expect(map).toHaveAttribute('data-flight', 'false');
  await tick(page, 5000);
  await expect.poll(() => count('data-flight-trail')).toBe(0);
  await expect(canvas).toHaveAttribute('data-rig-clip', /^(idle|walk|rest)$/);
  await expect(canvas).toHaveAttribute('data-foot-contact', '1.000');
  // Number(null) and Number('') are zero: require a real measurement first.
  await expect(canvas).toHaveAttribute('data-foot-error', /^\d+\.\d{3}$/);
  await expect.poll(() => count('data-foot-error')).toBeLessThan(0.04);
  await expect(canvas).toHaveAttribute('data-render-clearance', /^-?\d+\.\d{3}$/);
  await expect.poll(() => count('data-render-clearance')).toBeLessThanOrEqual(0.15);
});

test('jump twice takes off and low altitude descent lands without dropping', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  const jump = page.getByRole('button', { name: '점프', exact: true });
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5000));
  await jump.click();
  await tick(page, 100);
  expect(Number(await map.getAttribute('data-jump-height'))).toBeGreaterThan(0.1);
  await jump.click();
  await expect(map).toHaveAttribute('data-flight', 'true');
  const slider = page.getByRole('slider', { name: '목표 고도' });
  await slider.press('Home');
  await tick(page, 220);
  await expect(map).toHaveAttribute('data-landing', 'true');
  await tick(page, 3000);
  await expect(map).toHaveAttribute('data-flight', 'false');
  await expect(map).toHaveAttribute('data-altitude', '0');
});

test('카메라 회전 중 가리는 지형은 투명해지고 카메라 거리는 유지한다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 844, height: 390 });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  const canvas = map.locator('canvas');
  await expect(canvas).toHaveAttribute('data-renderer', /^(webgl|canvas)$/);
  test.skip((await canvas.getAttribute('data-renderer')) !== 'webgl', 'WebGL unavailable');
  await expect(canvas).toHaveAttribute('data-camera-occlusion', 'depth-fade');
  const distance = await canvas.getAttribute('data-camera-distance');
  expect(Number(distance)).toBeGreaterThan(3);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5000));
  for (let i = 1; i <= 4; i += 1) {
    await map.press('q');
    await tick(page, 160);
    await expect(canvas).toHaveAttribute('data-camera-distance', distance!);
    await expect(canvas).toHaveAttribute('data-camera-occlusion', 'depth-fade');
  }
});
