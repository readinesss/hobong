import { expect, test, type Page } from '@playwright/test';
import { APP_URL, fixture, openApp } from './helpers.ts';

const current = (page: Page) => page.locator('nav.tabs a[aria-current="page"]');

test('기본 홈: 업적을 본 뒤 새로 고쳐도 홈과 기존 캐릭터가 열린다', async ({ page }) => {
  const seed = JSON.parse(fixture('backup-v7.json'));
  seed.data.profile.rank = '9';
  seed.data.character.seenForms = [];
  seed.data.character.lastRank = '9';
  await openApp(page, { seed: JSON.stringify(seed) });
  await page.evaluate(() => {
    localStorage.removeItem('hobong.prefs');
  });
  await page.reload();
  await expect(current(page)).toHaveAttribute('href', '#home');
  // Simulate the unmarked address written by the old production version.
  await page.evaluate(() => history.replaceState(null, '', '#badges'));
  await page.reload();
  await expect(current(page)).toHaveAttribute('href', '#home');
  await page.locator('nav.tabs a[href="#badges"]').click();
  await expect(current(page)).toHaveAttribute('href', '#badges');
  await page.reload();
  await expect(current(page)).toHaveAttribute('href', '#home');
  await page.locator('nav.tabs a[href="#badges"]').click();
  const egg = page.locator('#dex [data-form="egg"]');
  await expect(egg.getByRole('button', { name: '알봉이의 모습 돌려 보기' })).toBeVisible();
  await expect(egg.getByRole('img', { name: '아직 만나지 못한 모습' })).toHaveCount(0);
  const colors = await egg.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
    const colors = new Set<string>();
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3]) colors.add(pixels.slice(i, i + 3).join(','));
    }
    return colors.size;
  });
  expect(colors).toBeGreaterThan(1);
});

test('시작 화면 설정은 이전 탭보다 우선하며 기본값으로 복구할 수 있다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json') });
  await page.locator('nav.tabs a[href="#settings"]').click();
  await page.getByLabel('시작 화면', { exact: true }).selectOption('leave');
  await page.locator('nav.tabs a[href="#badges"]').click();
  await page.reload();
  await expect(current(page)).toHaveAttribute('href', '#leave');
  await page.locator('nav.tabs a[href="#settings"]').click();
  await expect(page.getByLabel('시작 화면', { exact: true })).toHaveValue('leave');
  await page.getByRole('button', { name: '시작 화면 기본값(홈)으로 되돌리기' }).click();
  await page.reload();
  await expect(current(page)).toHaveAttribute('href', '#home');
  await page.goto(APP_URL + '#badges');
  await expect(current(page)).toHaveAttribute('href', '#badges');
  await page.reload();
  await expect(current(page)).toHaveAttribute('href', '#home');
});

test('새 실행에서 구버전 업적 주소보다 시작 설정을 우선한다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json') });
  await page.evaluate(() => {
    sessionStorage.setItem('hobong.nav.started', location.pathname);
    const prefs = JSON.parse(localStorage.getItem('hobong.prefs') ?? '{}');
    localStorage.setItem('hobong.prefs', JSON.stringify({ ...prefs, startTab: 'home' }));
  });
  await page.goto('about:blank');
  await page.goto(APP_URL + '#badges');
  await expect(current(page)).toHaveAttribute('href', '#home');
  expect(await page.evaluate(() => sessionStorage.getItem('hobong.nav.started'))).toBeNull();
  await page.goto('about:blank');
  await page.goto(APP_URL + '#/badges');
  await expect(current(page)).toHaveAttribute('href', '#badges');
  await page.reload();
  await expect(current(page)).toHaveAttribute('href', '#home');
});

test('하단 탭 순서는 기본값과 사용자 순서를 기억한다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json') });
  const tabs = page.locator('nav.tabs a');
  const tabOrder = () => tabs.evaluateAll((links) => links.map((a) => a.getAttribute('href')));
  const order = ['#home', '#leave', '#world', '#badges', '#card', '#settings'];
  await expect(tabs).toHaveCount(6);
  expect(await tabOrder()).toEqual(order);
  await page.locator('nav.tabs a[href="#settings"]').click();
  await page.getByRole('button', { name: '호봉월드 앞쪽으로' }).click();
  const changed = ['#home', '#world', '#leave', '#badges', '#card', '#settings'];
  expect(await tabOrder()).toEqual(changed);
  await page.reload();
  expect(await tabOrder()).toEqual(changed);
  await page.locator('nav.tabs a[href="#settings"]').click();
  await page.getByRole('button', { name: '탭 순서 기본값으로 되돌리기' }).click();
  expect(await tabOrder()).toEqual(order);
});

test('대우공무원 요건을 충족하면 별도 설정 없이 배지가 표시된다', async ({ page }) => {
  const seed = JSON.parse(fixture('backup-v7.json'));
  // The local track's senior-treatment rule is pending; use a verified national rule.
  seed.data.profile.track = 'general';
  seed.data.profile.payTable = 'table3';
  seed.data.profile.hireDate = '2015-03-10';
  seed.data.profile.rankDate = '2016-09-01';
  await openApp(page, { seed: JSON.stringify(seed) });
  const badge = page.getByRole('button', { name: '대우공무원', exact: true });
  await expect(badge).toBeVisible();
  await badge.click();
  await expect(page.getByRole('status').filter({ hasText: '근무기간 요건 충족' })).toBeVisible();
  await expect(page.getByRole('button', { name: '대우공무원 호봉이 미리 보기' })).toHaveCount(0);
});

test('대우공무원 요건 미충족 또는 규정 준비 중이면 배지를 표시하지 않는다', async ({ page }) => {
  const seed = JSON.parse(fixture('backup-v7.json'));
  seed.data.profile.track = 'general';
  seed.data.profile.payTable = 'table3';
  await openApp(page, { seed: JSON.stringify(seed) });
  const badge = page.getByRole('button', { name: '대우공무원', exact: true });
  await expect(badge).toHaveCount(0);
  seed.data.profile.track = 'localGeneral';
  seed.data.profile.payTable = null;
  seed.data.profile.hireDate = '2015-03-10';
  seed.data.profile.rankDate = '2016-09-01';
  await page.evaluate((value) => localStorage.setItem('hobong.data', value), JSON.stringify(seed));
  await page.reload();
  await expect(badge).toHaveCount(0);
});
