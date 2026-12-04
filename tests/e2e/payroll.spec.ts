import { expect, test } from '@playwright/test';
import { APP_URL, collectErrors, fixture, openApp, storedData } from './helpers.ts';

test('개인별 보수명세: 실제 항목과 공제 합계, 정정 원문 및 개인 정보 분리', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  const before = (await storedData(page))?.profile;
  await page.getByRole('button', { name: '개인별 보수명세', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '개인별 보수명세' });
  await expect(dialog.getByText('실수령액 합산:', { exact: false })).toHaveCount(0);
  await dialog.getByRole('button', { name: '금액 및 명세 입력 보기' }).click();
  await dialog.getByLabel('지급월', { exact: true }).fill('2026-06');
  await dialog.getByText('표 복사해서 붙여넣기', { exact: true }).click();
  await dialog
    .getByLabel('명세 표 붙여넣기')
    .fill('지급\t기본급\t1000000\n지급\t가상수당\t100000\n공제\t가상공제\t100000');
  await dialog.getByRole('button', { name: '표를 초안에 추가' }).click();
  await dialog.getByLabel('모든 지급·공제 항목을 확인했어요.').check();
  await expect(dialog.getByText('실수령액 합산: 1,000,000원')).toBeVisible();
  await dialog.getByRole('button', { name: '명세 저장' }).click();
  await expect(dialog.getByText('명세를 저장했어요.', { exact: true })).toBeVisible();
  await dialog.getByLabel('금액 (원)', { exact: true }).nth(1).fill('200000');
  await dialog.getByRole('button', { name: '명세 저장' }).click();
  const raw = await page.evaluate(() => localStorage.getItem('hobong.life.v1'));
  expect(JSON.parse(raw ?? '{}').payroll).toHaveLength(2);
  expect((await storedData(page))?.profile).toEqual(before);
  expect(errors).toEqual([]);
});

test('시작 화면은 기본 홈이며 설정한 화면과 명시 해시를 구분한다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json') });
  const tabs = page.getByRole('navigation', { name: '화면 이동' });
  await expect(tabs.getByRole('link', { name: '홈', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await tabs.getByRole('link', { name: '설정', exact: true }).click();
  await page.getByLabel('시작 화면', { exact: true }).selectOption('leave');
  await page.goto(APP_URL);
  await page.reload();
  await expect(tabs.getByRole('link', { name: '연가', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.goto(APP_URL + '#home');
  await page.reload();
  await expect(tabs.getByRole('link', { name: '홈', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
});
