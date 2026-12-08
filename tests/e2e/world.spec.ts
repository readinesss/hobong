import { expect, test, type Page } from '@playwright/test';
import { fixture, openApp, storedData, tick } from './helpers.ts';

async function menu(page: Page) {
  const button = page.getByRole('button', { name: '메뉴 ☰', exact: true });
  if (await button.isVisible()) await button.click();
}

test('호봉월드 이동·엽서·재입장과 인사 데이터 분리', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  const before = (await storedData(page))?.profile;
  const enter = page.getByRole('button', { name: '호봉월드 입장' });
  await enter.click();
  const dialog = page.getByRole('dialog', { name: '호봉월드 · 첫 번째 강변' });
  const map = dialog.getByRole('button', { name: /^탐험 지도/ });
  await expect(map).toBeFocused();
  await menu(page);
  await dialog.getByRole('button', { name: '2D 지도 보기' }).click();
  await map.press('ArrowUp');
  await expect(map).toHaveAttribute('data-world-y', '1');
  await map.press('Enter');
  await expect(dialog.getByText('엽서 1/7', { exact: true })).toBeVisible();
  for (let i = 0; i < 4; i += 1) await map.press('ArrowRight');
  await dialog.getByRole('button', { name: '아래 이동' }).click();
  await expect(map).toHaveAttribute('data-world-x', '5');
  await expect(map).toHaveAttribute('data-world-y', '2');
  await dialog.getByRole('button', { name: '여행 엽서 남기기' }).click();
  await expect(dialog.getByText('엽서 2/7', { exact: true })).toBeVisible();
  if (await dialog.getByRole('button', { name: '낮 풍경 보기' }).isVisible())
    await dialog.getByRole('button', { name: '낮 풍경 보기' }).click();
  await dialog.getByRole('button', { name: '밤 풍경 보기' }).click();
  await expect(dialog.getByRole('button', { name: '낮 풍경 보기' })).toBeVisible();
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();
  await expect(enter).toBeFocused();
  await page.reload();
  await enter.click();
  await menu(page);
  await expect(dialog.getByText('엽서 2/7', { exact: true })).toBeVisible();
  expect((await storedData(page))?.profile).toEqual(before);
});

test('호봉월드 활공과 생활 도감은 재입장 후에도 보존된다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  const enter = page.getByRole('button', { name: '호봉월드 입장' });
  await enter.click();
  const dialog = page.getByRole('dialog', { name: '호봉월드 · 첫 번째 강변' });
  const map = dialog.getByRole('button', { name: /^탐험 지도/ });
  await menu(page);
  await dialog.getByLabel('집 꾸미기').selectOption('lantern');
  await dialog.getByLabel('계절').selectOption('winter');
  await expect(map).toHaveAttribute('data-season', 'winter');
  await dialog.getByRole('button', { name: '2D 지도 보기' }).click();
  for (let i = 0; i < 4; i += 1) await map.press('ArrowRight');
  await map.press('ArrowDown');
  await dialog.getByRole('button', { name: '씨앗 심기' }).click();
  await dialog.getByRole('button', { name: '물 주기' }).click();
  await dialog.getByRole('button', { name: '물 주기' }).click();
  await expect(dialog.getByText('정원 · 꽃이 활짝')).toBeVisible();
  await map.press('ArrowRight');
  await dialog.getByRole('button', { name: '활공 시작' }).click();
  await map.press('ArrowRight');
  await expect(map).toHaveAttribute('data-world-x', '7');
  await expect(map).toHaveAttribute('data-flight', 'true');
  await dialog.getByRole('button', { name: '착지', exact: true }).click();
  await expect(map).toHaveAttribute('data-world-x', '6');
  await expect(map).toHaveAttribute('data-flight', 'false');
  await dialog.getByRole('button', { name: '둥지로 돌아가기' }).click();
  await expect(dialog.getByLabel('집 꾸미기')).toHaveValue('lantern');
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();
  await page.reload();
  await enter.click();
  await menu(page);
  await expect(dialog.getByLabel('집 꾸미기')).toHaveValue('lantern');
  await dialog.getByText('생활 도감', { exact: true }).click();
  await expect(dialog.getByText('정원: 꽃이 활짝')).toBeVisible();
});

test('물결 다리의 낚시 관찰은 도감에 저장되고 다른 물가로 안내한다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const before = (await storedData(page))?.profile;
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  await menu(page);
  await page.getByRole('button', { name: '2D 지도 보기' }).click();
  for (let i = 0; i < 2; i += 1) await map.press('ArrowDown');
  for (let i = 0; i < 6; i += 1) await map.press('ArrowRight');
  await expect(map).toHaveAttribute('data-world-x', '7');
  await expect(map).toHaveAttribute('data-world-y', '3');
  const fishing = page.getByRole('region', { name: '강변 낚시' });
  await fishing.getByRole('button', { name: '낚시하기 · 찌 던지기' }).click();
  await tick(page, 1800);
  await fishing.getByRole('button', { name: '낚싯줄 감기' }).click();
  await expect(fishing.getByRole('status')).toContainText('은빛 물고기');
  await expect(fishing.getByRole('button', { name: '이곳 관찰 완료' })).toBeDisabled();
  await expect(fishing.getByText('다른 물가도 찾아가 보세요.', { exact: false })).toBeVisible();
  await page.reload();
  await menu(page);
  await page.getByText('생활 도감', { exact: true }).click();
  await expect(page.getByText('은빛 물고기 · 관찰 완료', { exact: true })).toBeVisible();
  expect((await storedData(page))?.profile).toEqual(before);
});

test('낚시 중 다른 기록의 갱신으로 서식지가 완료되면 다시 시작 상태로 돌아간다', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const before = (await storedData(page))?.profile;
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  await menu(page);
  await page.getByRole('button', { name: '2D 지도 보기' }).click();
  for (let i = 0; i < 2; i += 1) await map.press('ArrowDown');
  for (let i = 0; i < 6; i += 1) await map.press('ArrowRight');
  await expect(map).toHaveAttribute('data-world-x', '7');
  await expect(map).toHaveAttribute('data-world-y', '3');
  const fishing = page.getByRole('region', { name: '강변 낚시' });
  await fishing.getByRole('button', { name: '낚시하기 · 찌 던지기' }).click();
  await tick(page, 1800);
  await expect(fishing.getByRole('button', { name: '낚싯줄 감기' })).toBeEnabled();
  await page.evaluate(() => {
    const key = 'hobong.world.v1';
    const raw = localStorage.getItem(key);
    const data = raw
      ? JSON.parse(raw)
      : {
          version: 1,
          postcards: [],
          scenery: [],
          life: { garden: 'empty', decoration: 'plain', fish: [], greeted: false },
          legacy: { postcards: null, scenery: null, life: null },
        };
    data.life.fish = ['silver'];
    const updated = JSON.stringify(data);
    localStorage.setItem(key, updated);
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: updated }));
  });
  await expect(fishing.getByRole('button', { name: '이곳 관찰 완료' })).toBeDisabled();
  await expect(fishing.getByRole('status')).toContainText('이미 모두 기록했어요');
  expect((await storedData(page))?.profile).toEqual(before);
});

test('입체 월드와 평면 지도 전환은 위치와 조작을 보존한다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  await page.getByRole('button', { name: '호봉월드 입장' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉월드 · 첫 번째 강변' });
  const map = dialog.getByRole('button', { name: /^탐험 지도/ });
  await expect(map).toHaveAttribute('data-voxel', 'true');
  await expect(map.locator('canvas')).toBeVisible();
  await map.focus();
  await page.keyboard.down('ArrowRight');
  await tick(page, 400);
  await page.keyboard.up('ArrowRight');
  await expect(map).toHaveAttribute('data-world-x', '2');
  await menu(page);
  await dialog.getByRole('button', { name: '카메라 회전' }).click();
  await dialog.getByRole('button', { name: '2D 지도 보기' }).click();
  await expect(map).toHaveAttribute('data-voxel', 'false');
  await expect(map).toHaveAttribute('data-world-x', '2');
  await dialog.getByRole('button', { name: '입체 월드 보기' }).click();
  await expect(map).toHaveAttribute('data-world-x', '2');
});

test('독립 호봉월드 메뉴에서 입장하고 새로고침해도 세계 화면을 유지한다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  await page.getByRole('link', { name: '호봉월드', exact: true }).click();
  await expect(page).toHaveURL(/#world$/);
  await expect(page.getByRole('heading', { name: '호봉월드 · 첫 번째 강변' })).toBeVisible();
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  await expect(map).toBeVisible();
  await map.focus();
  await page.keyboard.down('ArrowRight');
  await tick(page, 400);
  await page.keyboard.up('ArrowRight');
  await expect(map).toHaveAttribute('data-world-x', '2');
  await page.reload();
  await expect(map).toBeVisible();
  await page.getByRole('button', { name: '닫기', exact: true }).click();
  await expect(page).toHaveURL(/#home$/);
  await expect(page.locator('#status')).toBeVisible();
});

test('확장된 세계에서 목적지 길 안내와 수동 조작이 함께 작동한다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  await page.getByRole('link', { name: '호봉월드', exact: true }).click();
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  await menu(page);
  await page.getByLabel('목적지 길 안내').selectOption('forest');
  await expect(page.getByRole('button', { name: '길 안내 취소' })).toBeVisible();
  await map.press('ArrowRight');
  await expect(page.getByRole('button', { name: '길 안내 취소' })).toHaveCount(0);
  await map.press('f');
  await expect(map).toHaveAttribute('data-flight', 'true');
  await map.press('f');
  await expect(map).toHaveAttribute('data-landing', 'true');
  await tick(page, 3000);
  await expect(map).toHaveAttribute('data-flight', 'false');
});

test('3D 그래픽과 연속 비행 조작은 화면 전환 후에도 정상 동작한다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  const canvas = map.locator('canvas');
  await expect(canvas).toHaveAttribute('data-renderer', /^(webgl|canvas)$/);
  if ((await canvas.getAttribute('data-renderer')) === 'webgl') {
    const ok = await canvas.evaluate((element: HTMLCanvasElement) => {
      const gl = element.getContext('webgl');
      return !!gl && !gl.isContextLost() && gl.getError() === gl.NO_ERROR;
    });
    expect(ok).toBe(true);
  }
  await map.press('f');
  await expect(map).toHaveAttribute('data-flight', 'true');
  await page.keyboard.down('ArrowRight');
  await tick(page, 700);
  await page.keyboard.up('ArrowRight');
  await expect.poll(async () => Number(await map.getAttribute('data-world-x'))).toBeGreaterThan(2);
  await page.keyboard.down('r');
  await tick(page, 600);
  await page.keyboard.up('r');
  await map.press('f');
  await expect(map).toHaveAttribute('data-landing', 'true');
  await tick(page, 3000);
  await expect(map).toHaveAttribute('data-flight', 'false');
  await menu(page);
  await page.getByRole('button', { name: '둥지로 돌아가기' }).click();
  await expect(map).toHaveAttribute('data-world-x', '1');
  await menu(page);
  await page.getByRole('button', { name: '2D 지도 보기' }).click();
  await expect(map).toHaveAttribute('data-voxel', 'false');
});

test('높은 비행 고도에서 구름층을 지나 안전하게 착지한다', async ({ page }) => {
  // Headless software WebGL renders many real frames during climb and glide landing.
  test.setTimeout(240_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  const canvas = map.locator('canvas');
  await expect(canvas).toHaveAttribute('data-renderer', /^(webgl|canvas)$/);
  const webgl = (await canvas.getAttribute('data-renderer')) === 'webgl';
  await holdClock(page);
  await map.press('f');
  await expect(map).toHaveAttribute('data-flight', 'true');
  await page.keyboard.down('r');
  await tick(page, 14000);
  await page.keyboard.up('r');
  await expect(map).toHaveAttribute('data-altitude', '80');
  if (webgl) {
    await tick(page, 120);
    await expect(canvas).toHaveAttribute('data-atmosphere', 'clouds');
    await expect(canvas).toHaveAttribute('data-cloud-draw', 'active');
    await expect(canvas).toHaveAttribute('data-cloud-volume', /^(analytic|surface)$/);
    await expect(canvas).toHaveAttribute('data-static-shadows', 'off');
    await expect(canvas).toHaveClass(/aboveClouds/);
    const ok = await canvas.evaluate((element: HTMLCanvasElement) => {
      const gl = element.getContext('webgl');
      return !!gl && !gl.isContextLost() && gl.getError() === gl.NO_ERROR;
    });
    expect(ok).toBe(true);
  }
  await map.press('f');
  await expect(map).toHaveAttribute('data-landing', 'true');
  await tick(page, 15000);
  await expect(map).toHaveAttribute('data-flight', 'false');
  await expect(map).toHaveAttribute('data-altitude', '0');
});

test('높은 그래픽 품질의 WebGL 장면은 회전과 낮밤 전환을 유지한다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  const canvas = map.locator('canvas');
  await expect(canvas).toHaveAttribute('data-renderer', /^(webgl|canvas)$/);
  test.skip((await canvas.getAttribute('data-renderer')) !== 'webgl', 'WebGL unavailable');
  await holdClock(page);
  await menu(page);
  await page.getByLabel('그래픽 품질').selectOption('high');
  await expect(canvas).toHaveAttribute('data-quality', 'high');
  await expect(canvas).toHaveAttribute('data-vertex-layout', /^(vao|legacy)$/);
  if (await page.getByRole('button', { name: '밤 풍경 보기' }).isVisible())
    await page.getByRole('button', { name: '밤 풍경 보기' }).click();
  await page.getByRole('button', { name: '낮 풍경 보기' }).click();
  await tick(page, 160);
  await expect(canvas).toHaveAttribute('data-sky-mode', 'world');
  await expect(canvas).toHaveAttribute('data-static-shadows', /^(active|unavailable)$/);
  if (page.context().browser()?.browserType().name() === 'chromium') {
    await expect(canvas).toHaveAttribute('data-static-shadows', 'active');
  }
  await page.getByRole('button', { name: '카메라 회전', exact: true }).click();
  await page.getByRole('button', { name: '밤 풍경 보기' }).click();
  await tick(page, 160);
  await expect(canvas).toHaveAttribute('data-renderer', 'webgl');
  await expect(canvas).toHaveClass(/night/);
  await expect(canvas).toHaveAttribute('data-static-shadows', 'off');
  const ok = await canvas.evaluate((element: HTMLCanvasElement) => {
    const gl = element.getContext('webgl');
    return !!gl && !gl.isContextLost() && gl.getError() === gl.NO_ERROR;
  });
  expect(ok).toBe(true);
});

test('계절 풍경 수첩과 쓰다듬기 반응이 기존 인사기록을 바꾸지 않는다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const before = (await storedData(page))?.profile;
  await menu(page);
  await page.getByRole('button', { name: '호봉이 쓰다듬기' }).click();
  await expect(page.getByRole('status').filter({ hasText: '기분 좋게' })).toBeVisible();
  await page.getByRole('button', { name: '함께 풍경 감상' }).click();
  await expect(page.getByText('계절 풍경 1/28', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '함께 풍경 감상' }).click();
  await expect(page.getByText('계절 풍경 1/28', { exact: true })).toBeVisible();
  await page.getByLabel('계절').selectOption('winter');
  await page.getByRole('button', { name: '함께 풍경 감상' }).click();
  await expect(page.getByText('계절 풍경 2/28', { exact: true })).toBeVisible();
  await page.reload();
  await menu(page);
  await expect(page.getByText('계절 풍경 2/28', { exact: true })).toBeVisible();
  expect((await storedData(page))?.profile).toEqual(before);
});

test('카메라를 회전하면 같은 오른쪽 키가 화면 오른쪽으로 이동한다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  await menu(page);
  await page.getByRole('button', { name: '2D 지도 보기' }).click();
  for (let i = 0; i < 3; i += 1) await map.press('ArrowRight');
  for (let i = 0; i < 2; i += 1) await map.press('ArrowDown');
  await expect(map).toHaveAttribute('data-world-x', '4');
  await expect(map).toHaveAttribute('data-world-y', '3');
  await page.getByRole('button', { name: '입체 월드 보기' }).click();
  await expect
    .poll(async () => Number(await map.getAttribute('data-camera-angle')))
    .toBeCloseTo(Math.PI / 4, 2);
  await map.focus();
  await page.keyboard.down('ArrowRight');
  await tick(page, 420);
  await page.keyboard.up('ArrowRight');
  await expect(map).toHaveAttribute('data-world-x', '5');
  await expect(map).toHaveAttribute('data-world-y', '2');
  await page.getByRole('button', { name: '카메라 회전' }).click();
  await expect
    .poll(async () => Number(await map.getAttribute('data-camera-angle')))
    .toBeCloseTo((Math.PI * 3) / 4, 2);
  await map.focus();
  await page.keyboard.down('ArrowRight');
  await tick(page, 420);
  await page.keyboard.up('ArrowRight');
  await expect(map).toHaveAttribute('data-world-x', '4');
  await expect(map).toHaveAttribute('data-world-y', '1');
  await menu(page);
  await page.getByRole('button', { name: '2D 지도 보기' }).click();
  await map.press('ArrowRight');
  await expect(map).toHaveAttribute('data-world-x', '5');
  await expect(map).toHaveAttribute('data-world-y', '1');
});

test('길게 누르면 걷고 키를 놓거나 포커스를 잃으면 멈춘다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  await menu(page);
  await page.getByRole('button', { name: '2D 지도 보기' }).click();
  await map.focus();
  await page.keyboard.down('ArrowRight');
  await tick(page, 850);
  await page.keyboard.up('ArrowRight');
  const stopped = Number(await map.getAttribute('data-world-x'));
  expect(stopped).toBeGreaterThanOrEqual(4);
  await tick(page, 800);
  await expect(map).toHaveAttribute('data-world-x', String(stopped));
  await page.keyboard.down('ArrowLeft');
  await page.getByLabel('계절').focus();
  const blurred = await map.getAttribute('data-world-x');
  await tick(page, 800);
  await page.keyboard.up('ArrowLeft');
  await expect(map).toHaveAttribute('data-world-x', blurred!);
});

test('같은 방향의 두 키 중 하나만 놓아도 나머지 키로 계속 걷는다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  await menu(page);
  await page.getByRole('button', { name: '2D 지도 보기' }).click();
  await map.focus();
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('d');
  await page.keyboard.up('d');
  const before = Number(await map.getAttribute('data-world-x'));
  await tick(page, 450);
  expect(Number(await map.getAttribute('data-world-x'))).toBeGreaterThan(before);
  await page.keyboard.up('ArrowRight');
  const stopped = await map.getAttribute('data-world-x');
  await tick(page, 800);
  await expect(map).toHaveAttribute('data-world-x', stopped!);
});

test('화면 방향 버튼 길게 누르기와 카메라 초기화', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  await menu(page);
  await page.getByRole('button', { name: '2D 지도 보기' }).click();
  const right = page.getByRole('button', { name: '오른쪽 이동' });
  await right.scrollIntoViewIfNeeded();
  const b = (await right.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await tick(page, 850);
  await page.mouse.up();
  const x = Number(await map.getAttribute('data-world-x'));
  expect(x).toBeGreaterThanOrEqual(4);
  await tick(page, 700);
  await expect(map).toHaveAttribute('data-world-x', String(x));
  await page.getByRole('button', { name: '입체 월드 보기' }).click();
  await page.getByRole('button', { name: '카메라 회전', exact: true }).click();
  await page.getByRole('button', { name: '시점 초기화' }).click();
  await expect
    .poll(async () => Number(await map.getAttribute('data-camera-angle')))
    .toBeCloseTo(Math.PI / 4, 2);
});

test('집 안에서 교감하고 나오면 기존 월드 위치와 데이터가 보존된다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  const before = (await storedData(page))?.profile;
  await menu(page);
  await page.getByRole('button', { name: '집 안으로 들어가기' }).click();
  await expect(map).toHaveAttribute('data-indoors', 'true');
  await expect(map.locator('canvas')).toBeVisible();
  await expect(page.getByRole('button', { name: '자유 비행', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '호봉이 쓰다듬기' }).click();
  await expect(page.getByRole('status').filter({ hasText: '기분 좋게' })).toBeVisible();
  await page.getByLabel('집 꾸미기').selectOption('books');
  await page.getByRole('button', { name: '집 밖으로 나가기' }).click();
  await expect(map).toHaveAttribute('data-indoors', 'false');
  await expect(map).toHaveAttribute('data-world-x', '1');
  await expect(map).toHaveAttribute('data-world-y', '1');
  expect((await storedData(page))?.profile).toEqual(before);
});

test('입장 즉시 전체 화면이며 메뉴를 열고 닫아도 위치가 유지된다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  const world = page.locator('[data-world-fullscreen]');
  await expect(world).toHaveAttribute('data-world-fullscreen', 'true');
  await expect(page.getByLabel('월드 메뉴')).toBeHidden();
  await map.focus();
  await page.keyboard.down('ArrowRight');
  await tick(page, 400);
  await page.keyboard.up('ArrowRight');
  await expect(map).toHaveAttribute('data-world-x', '2');
  await menu(page);
  await expect(page.getByLabel('월드 메뉴')).toBeVisible();
  await page.getByRole('button', { name: '게임 계속' }).click();
  await expect(map).toHaveAttribute('data-world-x', '2');
  await expect(world).toHaveAttribute('data-world-fullscreen', 'true');
});

/**
 * 가짜 시계를 멈춘다. 움직임을 켠 월드는 3D 장면을 쉬지 않고 그리는데, 가짜 시계는
 * requestAnimationFrame 도 타이머로 바꿔 돌린다. CI의 WebKit(소프트웨어 GPU)에서는 이 무거운 타이머가
 * 화면 갱신을 계속 밀어내, Playwright 가 누르기 전에 기다리는 '멈춰 있음(stable)' 검사(진짜 rAF 로 잰다)가
 * 30초 동안 한 번도 돌지 못했다(world.spec.ts:285 간헐 실패). 시계를 멈추면 장면은 마지막 그림에 서고,
 * 누르기·포커스 확인은 그대로 한다. 실제 브라우저의 rAF 는 화면 갱신 안에서 돌아 이 문제가 없다.
 */
async function holdClock(page: Page) {
  // 묻고 멈추는 사이에도 시계가 흐르므로 조금 앞(5초)에서 멈춘다. 건너뛰는 동안 밀린 타이머는 한 번씩만 돈다.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5_000));
}

test('홈 호봉이가 프레임을 벗어나 비행하고 월드 창이 열린다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const seed = JSON.parse(fixture('backup-v7.json'));
  seed.data.settings.reduceMotion = false;
  await openApp(page, { seed: JSON.stringify(seed), hash: 'home' });
  const source = page.locator('#status .pet canvas');
  await source.scrollIntoViewIfNeeded();
  // Call the real entry button while the profile canvas is visible.
  await page
    .getByRole('button', { name: '호봉월드 입장' })
    .evaluate((el: HTMLButtonElement) => el.click());
  await expect(page.locator('body > .world-departure-sprite')).toHaveCount(1);
  await expect(source).toHaveCSS('visibility', 'hidden');
  await tick(page, 1050);
  await expect(page.locator('.world-departure-sprite')).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: '호봉월드 · 첫 번째 강변' })).toBeVisible();
  // 월드 창은 상태창 안이 아니라 본문 밖 앱 최상위 한 곳에 열린다(docs/world W0-01).
  await expect(
    page.locator('main').getByRole('dialog', { name: '호봉월드 · 첫 번째 강변' }),
  ).toHaveCount(0);
  await expect(source).not.toHaveCSS('visibility', 'hidden');
  await holdClock(page);
  await page.getByRole('button', { name: '닫기', exact: true }).click();
  await expect(page.getByRole('button', { name: '호봉월드 입장' })).toBeFocused();
});

/** 생활 창의 [호봉월드 입장]으로 연 월드 창도 앱 최상위 한 곳에 열리고, 닫으면 그 단추로 돌아온다(W0-01). */
async function enterWorldFromLife(page: Page) {
  const life = page.getByRole('dialog', { name: '호봉이와 나의 생활' });
  const enter = life.getByRole('button', { name: '호봉월드 입장' });
  await enter.click();
  const world = page.getByRole('dialog', { name: '호봉월드 · 첫 번째 강변' });
  await expect(world).toHaveCount(1);
  await expect(world).toBeVisible();
  await expect(
    page.locator('main').getByRole('dialog', { name: '호봉월드 · 첫 번째 강변' }),
  ).toHaveCount(0);
  // 시작 화면에는 '움직임 줄이기' 설정이 아직 없어 장면이 계속 움직인다.
  await holdClock(page);
  await world.getByRole('button', { name: '닫기', exact: true }).click();
  await expect(world).toHaveCount(0);
  await expect(life).toBeVisible();
  await expect(enter).toBeFocused();
}

test('홈의 생활 창에서 연 월드 창은 본문 밖에 열리고, 닫으면 입장 단추로 돌아간다', async ({
  page,
}) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  await page.getByRole('button', { name: '나의 생활 성장' }).click();
  await enterWorldFromLife(page);
});

test('시작 화면의 공통 생활 창에서도 월드 창이 열리고 닫힌다', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: '공통 생활 모드 열기' }).click();
  await enterWorldFromLife(page);
});

test('움직임 줄이기 설정은 입장 애니메이션을 건너뛴다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  await page.getByRole('button', { name: '호봉월드 입장' }).click();
  await expect(page.getByRole('dialog', { name: '호봉월드 · 첫 번째 강변' })).toBeVisible();
  await expect(page.locator('.world-departure-sprite')).toHaveCount(0);
});

test('월드 여정 파일을 빈 브라우저에서 확인·적용하고 재방문 후 되돌린다', async ({
  page,
  browser,
}) => {
  await openApp(page, { seed: fixture('backup-v7.json') });
  await page.evaluate(() => {
    localStorage.setItem('hobong.world-postcards.v1', '["home","garden"]');
    localStorage.setItem('hobong.world-scenery.v1', '["garden:spring"]');
    localStorage.setItem(
      'hobong.world-life.v1',
      JSON.stringify({ garden: 'sprout', decoration: 'books', greeted: true, fish: ['silver'] }),
    );
  });
  await page.getByRole('button', { name: '호봉월드 입장' }).click();
  await holdClock(page);
  await menu(page);
  await expect(page.getByText('엽서 2/7', { exact: true })).toBeVisible();
  await page.getByText('여정 파일 옮기기', { exact: true }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: '여정 파일 내려받기' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('hobong-journey-v1.json');
  const path = await download.path();
  const clean = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const target = await clean.newPage();
    async function visit() {
      await target.getByRole('button', { name: '공통 생활 모드 열기' }).click();
      await target.getByRole('button', { name: '호봉월드 입장' }).click();
      await holdClock(target);
      await menu(target);
      await target.getByText('여정 파일 옮기기', { exact: true }).click();
    }
    await openApp(target);
    await visit();
    const file = target.getByLabel('여정 파일 불러오기');
    await file.setInputFiles(path);
    await expect(target.getByText('엽서 0/7', { exact: true })).toBeVisible();
    await target.getByRole('button', { name: '이 여정 적용' }).click();
    await expect(target.getByText('엽서 2/7', { exact: true })).toBeVisible();
    await expect(target.getByLabel('집 꾸미기')).toHaveValue('books');
    expect(
      await target.evaluate(() => JSON.parse(localStorage.getItem('hobong.world.v1')!)),
    ).toMatchObject({
      postcards: ['home', 'garden'],
      scenery: ['garden:spring'],
      life: { garden: 'sprout', decoration: 'books', greeted: true, fish: ['silver'] },
    });
    await target.reload();
    await visit();
    await target.getByRole('button', { name: '불러오기 전 여정으로 되돌리기' }).click();
    await expect(target.getByText('엽서 0/7', { exact: true })).toBeVisible();
    expect(await storedData(target)).toBeNull();
  } finally {
    await clean.close();
  }
});

test('두 탭의 월드 기록이 함께 남고 미리보기 뒤 바뀐 여정은 덮어쓰지 않는다', async ({
  page,
  context,
}) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  const other = await context.newPage();
  await other.addInitScript(() => {
    Object.defineProperty(navigator, 'locks', { value: undefined });
  });
  await openApp(other, { hash: 'home' });
  for (const tab of [page, other]) {
    await tab.getByRole('button', { name: '호봉월드 입장' }).click();
    await holdClock(tab);
    await menu(tab);
    await expect(tab.getByLabel('집 꾸미기')).toBeEnabled();
    await tab.getByLabel('계절').selectOption('spring');
    await expect(tab.getByRole('button', { name: /^탐험 지도/ })).toHaveAttribute(
      'data-season',
      'spring',
    );
  }
  await page.getByText('여정 파일 옮기기', { exact: true }).click();
  await page.getByLabel('여정 파일 불러오기').setInputFiles({
    name: 'hobong-journey-v1.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'hobong-journey',
        version: 1,
        postcards: ['garden'],
        scenery: [],
        life: { garden: 'empty', decoration: 'plain', fish: [], greeted: false },
      }),
    ),
  });
  const apply = page.getByRole('button', { name: '이 여정 적용' });
  await expect(apply).toBeVisible();
  await Promise.all([
    page.getByRole('button', { name: '함께 풍경 감상' }).click(),
    other.getByLabel('집 꾸미기').selectOption('lantern'),
  ]);
  await expect(page.getByLabel('집 꾸미기')).toHaveValue('lantern');
  await expect(other.getByText(/^계절 풍경 1\//)).toBeVisible();
  await apply.click();
  await expect(
    page
      .locator('details[open]')
      .getByRole('status')
      .filter({ hasText: '그사이 월드 기록이 바뀌었어요' }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('hobong.world.v1')!)),
  ).toMatchObject({
    postcards: [],
    scenery: ['home:spring'],
    life: { decoration: 'lantern' },
  });
});

test('구버전 탭의 늦은 저장은 명시적으로 확인할 때까지 덮어쓰지 않는다', async ({
  page,
  context,
}) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  await page.evaluate(() => localStorage.setItem('hobong.world-postcards.v1', '["home"]'));
  await page.getByRole('button', { name: '호봉월드 입장' }).click();
  await holdClock(page);
  await menu(page);
  await expect(page.getByText('엽서 1/7', { exact: true })).toBeVisible();
  const old = await context.newPage();
  try {
    await openApp(old, { hash: 'home' });
    await old.evaluate(() =>
      localStorage.setItem('hobong.world-postcards.v1', '["home","garden"]'),
    );
    await page.bringToFront();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('hobong.world-postcards.v1')))
      .toBe('["home","garden"]');
    await page.getByText('여정 파일 옮기기', { exact: true }).click();
    await expect(page.getByRole('button', { name: '이전 탭에서 바뀐 구획 적용' })).toBeVisible();
    await expect(page.getByLabel('집 꾸미기')).toBeDisabled();
    await old.close();
    await page.getByRole('button', { name: '이전 탭에서 바뀐 구획 적용' }).click();
    await expect(page.getByText('엽서 2/7', { exact: true })).toBeVisible();
    await expect(page.getByLabel('집 꾸미기')).toBeEnabled();
  } finally {
    if (!old.isClosed()) await old.close();
  }
});

test('3D keyboard motion preserves fractional positions and releases without a tile snap', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  await map.focus();
  await page.keyboard.down('ArrowDown');
  await tick(page, 170);
  await page.keyboard.up('ArrowDown');
  const x = Number(await map.getAttribute('data-ground-x'));
  const y = Number(await map.getAttribute('data-ground-y'));
  expect(x).toBeGreaterThan(1.1);
  expect(y).toBeGreaterThan(1.1);
  expect(x).not.toBe(Math.round(x));
  expect(y).not.toBe(Math.round(y));
  await tick(page, 500);
  await expect(map).toHaveAttribute('data-ground-x', String(x));
  await expect(map).toHaveAttribute('data-ground-y', String(y));
});

test('가방의 수집품 힌트에서 목적지까지 길 안내를 시작한다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  await menu(page);
  await page.getByRole('button', { name: '2D 지도 보기' }).click();
  await page.getByRole('button', { name: /^🎒 가방/ }).click();
  await page.getByText('미발견 수집품 힌트', { exact: true }).click();
  await page.getByRole('button', { name: '새싹 꽃핀 길 안내' }).click();
  await expect(page.getByLabel('가방 패널')).toBeHidden();
  await tick(page, 3500);
  await expect(map).toHaveAttribute('data-world-x', '5');
  await expect(map).toHaveAttribute('data-world-y', '2');
  await page.getByRole('button', { name: /^🎒 가방/ }).click();
  await expect(page.getByRole('button', { name: /채집 · 새싹 꽃핀/ })).toBeVisible();
});
