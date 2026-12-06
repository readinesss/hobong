/**
 * #57 남은 연가 소진 페이스 한 줄(연가 화면 '올해 연가' 창). 시계는 helpers 의 NOW(2026-11-25 수)로 고정한다.
 * PACE_SHOTS=<폴더> 를 주면 1280·360px 스크린샷을 남긴다(눈으로 보려고).
 */
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { makeSeedV7, openApp, tick } from './helpers.ts';

const SHOTS = process.env.PACE_SHOTS;

/** v7 저장본에 올해 부여 일수(직접 넣은 값)·연가 정리 값을 넣는다 */
function seed(leave: { grant?: number; years?: object; records?: unknown[] } = {}): string {
  const env = JSON.parse(makeSeedV7()) as {
    data: { leave: { records: unknown[]; years: object; grantOverrideHours: object } };
  };
  if (leave.grant !== undefined) env.data.leave.grantOverrideHours = { '2026': leave.grant * 8 };
  env.data.leave.years = leave.years ?? {};
  env.data.leave.records = leave.records ?? [];
  return JSON.stringify(env);
}

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: width === 360 ? 760 : 900 });
    await page.locator('#leave-pace').scrollIntoViewIfNeeded();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `${name} ${width}px 가로 넘침`).toBeLessThanOrEqual(0);
    await page.screenshot({ path: join(SHOTS, `pace-${name}-${width}.png`) });
  }
}

test.describe('남은 연가 쓰기 페이스(#57)', () => {
  test('주 1일이면 12월 18일에 다 쓰고, 페이스를 바꾸면 한 줄이 바뀌어 읽히며 이 기기에 기억한다', async ({
    page,
  }) => {
    await openApp(page, { seed: seed({ grant: 4 }), hash: 'leave' });
    const pace = page.locator('#leave-pace');
    await expect(pace).toContainText('참고용');
    const line = pace.locator('#leave-pace-line');
    await expect(line).toHaveText('남은 4일, 주 1일씩 쓰면 12월 18일에 다 써요.');
    // 징검돌 네 개(금요일들)
    await expect(pace.locator('.stone:not(.left)')).toHaveText(['27', '4', '11', '18']);
    await expect(pace.locator('.sr-only').last()).toContainText('11월 27일 (금)');
    await shot(page, 'finish');

    // 키보드로 고른다(라디오 묶음: → 로 옮기며 고른다)
    const group = pace.getByRole('radiogroup');
    await group.getByRole('radio', { name: '주 1일' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(group.getByRole('radio', { name: '주 2일' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(line).toHaveText('남은 4일, 주 2일씩 쓰면 12월 4일에 다 써요.');
    await expect(pace.getByRole('status')).toHaveText(
      '남은 4일, 주 2일씩 쓰면 12월 4일에 다 써요.',
    );

    await group.getByRole('radio', { name: '월 2일' }).click();
    await expect(line).toHaveText('남은 4일, 월 2일씩이면 12월 31일까지 3일만 쓰고 1일이 남아요.');
    const advice = pace.locator('#leave-pace-advice');
    await expect(advice).toContainText('주 1일씩이면 12월 18일에 다 쓸 수 있어요.');
    await expect(advice).toContainText('보상하지 않는 일수');
    await expect(pace.locator('.stone.left')).toHaveCount(1);

    // 이 기기 편의 값에 기억하고, 사용자 데이터에는 넣지 않는다
    const prefs = await page.evaluate(() => localStorage.getItem('hobong.prefs'));
    expect(JSON.parse(prefs ?? '{}')).toMatchObject({ leavePace: 'month2' });
    expect(await page.evaluate(() => localStorage.getItem('hobong.data'))).not.toContain('month2');
    await page.reload();
    await page.goto(page.url().split('#')[0] + '#leave');
    await tick(page);
    await expect(page.locator('#leave-pace-line')).toContainText('월 2일씩이면');
  });

  test('못 다 쓰면 연말 정리(보상·저축)로 부드럽게 알리고, 넣어 둔 보상하지 않는 일수를 쓴다', async ({
    page,
  }) => {
    // 자동 계산 17일, 보상하지 않는 일수 10일을 넣어 둔 해
    await openApp(page, {
      seed: seed({
        years: { '2026': { unpaidDays: 10, capDays: null, midYear: null, compDays: null } },
      }),
      hash: 'leave',
    });
    const pace = page.locator('#leave-pace');
    await expect(pace.locator('#leave-pace-line')).toHaveText(
      '남은 17일, 주 1일씩이면 12월 31일까지 6일만 쓰고 11일이 남아요.',
    );
    const advice = pace.locator('#leave-pace-advice');
    // 남는 11일 중 부여 17 − 보상하지 않는 10 = 7일까지만 보상·저축 몫 → 4일은 사라질 수 있다
    await expect(advice).toContainText("넣어 둔 '보상하지 않는 일수' 안에서 4일이 남아");
    await expect(advice).toContainText('보상받거나 저축할 수 있어요');
    await shot(page, 'left');
  });

  test('이미 기록한 날·예정은 빼고 놓는다', async ({ page }) => {
    const records = [
      { id: 'a', date: '2026-11-27', hours: 8, kind: 'day', memo: '', pool: 'annual' },
    ];
    await openApp(page, { seed: seed({ grant: 3, records }), hash: 'leave' });
    const pace = page.locator('#leave-pace');
    await expect(pace.locator('#leave-pace-line')).toHaveText(
      '남은 2일(예정 기록은 빼고), 주 1일씩 쓰면 12월 4일에 다 써요.',
    );
    // 11월 27일(금)은 이미 기록해 그 주는 목요일
    await expect(pace.locator('.stone:not(.left)')).toHaveText(['26', '4']);
  });

  test('남은 연가가 없으면 보이지 않는다', async ({ page }) => {
    await openApp(page, { seed: seed({ grant: 0 }), hash: 'leave' });
    await expect(page.locator('#leave-summary')).toBeVisible();
    await expect(page.locator('#leave-pace')).toHaveCount(0);
  });
});
