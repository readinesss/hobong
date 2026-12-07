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
  // Simulate a delayed window resize event; the live orientation query must still stop input.
  await page.evaluate(() => {
    window.addEventListener('resize', (event) => event.stopImmediatePropagation(), {
      capture: true,
      once: true,
    });
  });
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

test('모바일 상승 버튼으로 40m에 도달하고 가로 회전 뒤에도 착지한다', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  const canvas = map.locator('canvas');
  await expect(canvas).toHaveAttribute('data-renderer', /^(webgl|canvas)$/);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5000));
  await page.getByRole('button', { name: '비행 (F)', exact: true }).click();
  const up = page.getByRole('button', { name: '상승 (R)', exact: true });
  const box = (await up.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await tick(page, 8000);
  await page.mouse.up();
  await tick(page, 160);
  await expect(map).toHaveAttribute('data-altitude', '40');
  await page.setViewportSize({ width: 844, height: 390 });
  await tick(page, 200);
  await expect(map).toHaveAttribute('data-altitude', '40');
  const rect = (await map.boundingBox())!;
  expect(rect.width).toBeGreaterThanOrEqual(842);
  expect(rect.height).toBeGreaterThanOrEqual(388);
  await page.getByRole('button', { name: '착지 (F)', exact: true }).click();
  await expect(map).toHaveAttribute('data-flight', 'false');
  await expect(map).toHaveAttribute('data-altitude', '0');
});
