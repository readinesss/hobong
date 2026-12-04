/**
 * #42 '만약에' 비교: 생애 봉급 창 → 대화상자 → 승진 달·퇴직 달을 바꾸면 숫자가 바뀌고, 금액 가리기를 따르고,
 * 닫으면 저장본은 그대로다. 데스크톱(1280)과 휴대폰(360) 둘 다 돈다(playwright.config 의 mobileOnly).
 *
 * 엔진에 기대지 않게: 시계는 pauseAt 으로 세우고(실제 시간과 함께 흐르지 않는다), 금액은 화면 글자(만 원 단위)만 견준다.
 * 기대값은 단위 테스트(whatif.test.ts)가 2026년 봉급표로 셈한 값과 같다.
 * WHATIF_SHOTS_DIR 를 주면 스크린샷을 남긴다.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  APP_URL,
  NOW,
  closeDialogs,
  collectErrors,
  fillMonth,
  makeSeedV7,
  storedData,
  tick,
  type SeedProfileV4,
  type SeedV7,
} from './helpers.ts';

const SHOTS = process.env.WHATIF_SHOTS_DIR;

async function shot(page: Page, name: string, project: string) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${project}-${name}.png`) });
}

/** 저장본을 넣고 시계를 세운 채 연다 */
async function openPaused(page: Page, profile: SeedProfileV4 = {}, v7: SeedV7 = {}) {
  const at = Date.parse(NOW);
  await page.clock.install({ time: new Date(at - 60_000) });
  await page.goto(APP_URL);
  await page.evaluate(
    (value) => window.localStorage.setItem('hobong.data', value),
    makeSeedV7(profile, v7),
  );
  await page.clock.pauseAt(new Date(at));
  await page.reload();
  await tick(page, 2500);
  await closeDialogs(page);
  // 처음 열 때 뜨는 알림(새 배지 등)이 사라질 때까지 세운 시계를 돌린다(대화상자 단추를 가리지 않게)
  await tick(page, 15_000);
}

/**
 * 대화상자 안에서 누를 수 있는 상자가 44px 보다 작은 것(responsive.spec.ts 의 smallTargets 와 같은 잣대:
 * 테두리 밖으로 넓힌 ::before/::after 는 누를 수 있는 영역에 넣는다)
 */
function smallTargets(): string[] {
  const out: string[] = [];
  const reach = (el: Element) => {
    let m = 0;
    for (const pe of ['::before', '::after']) {
      const s = getComputedStyle(el, pe);
      if (s.content === 'none' || s.position !== 'absolute') continue;
      const v = [s.top, s.right, s.bottom, s.left].map((x) => parseFloat(x) || 0);
      m = Math.max(m, -Math.min(...v));
    }
    return m;
  };
  const root = document.querySelector('[role="dialog"]') ?? document;
  for (const el of root.querySelectorAll<HTMLElement>('button, summary, input')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const x = reach(el);
    if (r.height + 2 * x < 43.5 || r.width + 2 * x < 43.5)
      out.push(`${el.tagName}#${el.id} ${Math.round(r.width)}×${Math.round(r.height)}`);
  }
  return out;
}

const dialog = (page: Page) => page.getByRole('dialog', { name: '만약에 비교' });

async function openWhatIf(page: Page) {
  const button = page.locator('#lifetime-whatif-open');
  await button.scrollIntoViewIfNeeded();
  await button.click();
  await expect(dialog(page)).toBeVisible();
}

const POLICE: SeedProfileV4 = {
  track: 'police',
  payTable: null,
  rank: '경정',
  birthDate: '1980-08-15',
  hireDate: '2005-04-01',
  rankDate: '2020-03-01',
  step: 22,
  nextStepDate: '2027-04-01',
};
const TEACHER: SeedProfileV4 = {
  track: 'teacher',
  payTable: null,
  rank: '교원',
  birthDate: '1985-05-20',
  hireDate: '2010-03-01',
  rankDate: '2010-03-01',
  step: 25,
  nextStepDate: '2027-03-01',
};

test.describe('만약에 비교', () => {
  test('열기 → 바꾸기 → 숫자 → 금액 가리기 → 닫으면 저장값 그대로', async ({ page }, info) => {
    const errors = collectErrors(page);
    await openPaused(page);
    const before = JSON.stringify(await storedData(page));
    await openWhatIf(page);
    const d = dialog(page);

    // 처음에는 두 경로가 같다
    await expect(d.locator('#whatif-base-total')).toHaveText('약 12억 3,576만 원');
    await expect(d.locator('#whatif-alt-total')).toHaveText('약 12억 3,576만 원');
    await expect(d.locator('#whatif-total-diff')).toHaveText('차이 없음');
    await expect(d.locator('#whatif-paydays-diff')).toContainText('차이 없음');
    await expect(d.locator('#whatif-base-line')).toHaveText('2056년 6월 30일까지 · 승진 없이');
    await shot(page, 'open', info.project.name);

    // 승진 달: 2027년 1월(그날 정기승급과 같은 날) → 9급 6호봉 → 8급 5호봉, 월 +67,100원
    await fillMonth(page, '다음 승진 달', '2027', '01');
    await expect(d.locator('#whatif-monthly')).toContainText('+67,100원');
    await expect(d.locator('#whatif-step-change')).toHaveText('(9급 6호봉 → 8급 5호봉)');
    await expect(d.locator('#whatif-alt-line')).toHaveText(
      '2056년 6월 30일까지 · 2027년 1월에 8급 승진',
    );
    await expect(d.locator('#whatif-alt-total')).toHaveText('약 13억 2,262만 원');
    await expect(d.locator('#whatif-total-diff')).toHaveText('약 +8,686만 원');
    await expect(d.locator('#whatif-live')).toContainText('봉급 합계 차이는 약 +8,686만 원이고');
    await shot(page, 'promote', info.project.name);

    // 퇴직 달을 앞당긴다: 2050년 12월 → 월급날 66번 적다
    await fillMonth(page, '퇴직 달(임시)', '2050', '12');
    await expect(d.locator('#whatif-paydays-diff')).toContainText('−66번');
    await expect(d.locator('#whatif-paydays-diff')).toContainText('(355번 → 289번)');
    await expect(d.locator('#whatif-alt-line')).toHaveText(
      '2050년 12월 31일까지 · 2027년 1월에 8급 승진',
    );

    // 고를 수 없는 승진 달(퇴직 달 뒤)은 숫자를 그 값으로 바꾸지 않고 까닭을 보인다
    await fillMonth(page, '다음 승진 달', '2051', '01');
    await expect(d.getByText('퇴직하는 달(2050년 12월)까지만 고를 수 있어요.')).toBeVisible();
    await expect(d.locator('#whatif-alt-line')).toHaveText('2050년 12월 31일까지 · 승진 없이');
    await fillMonth(page, '다음 승진 달', '2027', '01');

    // 막대: 금액을 보일 때만
    await expect(d.locator('.bar')).toHaveCount(2);
    await expect(d.locator('#whatif-notice')).toContainText('실수령액');
    await expect(d.locator('#whatif-notice')).toContainText('2026년 표');

    // 닫고 '오늘' 창에서 금액 가리기를 켠 뒤 다시 연다 — 고른 달은 사라졌고, 금액·막대가 가려진다
    await d.locator('#whatif-close').click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(page.locator('#lifetime-whatif-open')).toBeFocused();
    expect(JSON.stringify(await storedData(page))).toBe(before);

    await page
      .locator('#today')
      .getByRole('button', { name: '금액 다시 가리기', exact: true })
      .click();
    await tick(page, 300);
    await openWhatIf(page);
    await expect(page.getByLabel('다음 승진 달 연도')).toHaveValue('');
    await fillMonth(page, '다음 승진 달', '2027', '01');
    await expect(d.locator('#whatif-alt-total')).toHaveText('●●●,●●●원');
    await expect(d.locator('#whatif-total-diff')).not.toContainText('만');
    await expect(d.locator('#whatif-monthly')).not.toContainText('67,100');
    await expect(d.locator('.bar')).toHaveCount(0);
    await expect(d.locator('#whatif-bars-masked')).toBeVisible();
    await expect(d.locator('#whatif-live')).not.toContainText('원');
    // 호봉 바뀜과 월급날 수는 금액이 아니라 보인다
    await expect(d.locator('#whatif-step-change')).toHaveText('(9급 6호봉 → 8급 5호봉)');
    await shot(page, 'masked', info.project.name);

    // Esc 로 닫는다. 저장본은 금액 가리기만 바뀌었다
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    const after = await storedData(page);
    expect(after?.settings.hideAmounts).toBe(true);
    expect(after?.plan.retireMonth).toBeNull();
    expect(JSON.stringify(after?.profile)).toBe(
      JSON.stringify((JSON.parse(before) as { profile: unknown }).profile),
    );
    expect(errors).toEqual([]);
  });

  test('키보드만으로 열고 바꾸고 닫는다', async ({ page }) => {
    await openPaused(page);
    const open = page.locator('#lifetime-whatif-open');
    await open.scrollIntoViewIfNeeded();
    await open.focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeVisible();
    await page.getByLabel('다음 승진 달 연도').focus();
    await page.keyboard.type('2027');
    // 연도 네 자리를 치면 월 칸으로 넘어간다
    await page.keyboard.type('01');
    await expect(dialog(page).locator('#whatif-monthly')).toContainText('+67,100원');
    // 누를 수 있는 것은 44px 이상(테두리까지 넓힌 영역 포함), 가로로 넘치지 않는다
    await dialog(page).locator('#whatif-how summary').click();
    expect(await page.evaluate(smallTargets)).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    await dialog(page).locator('#whatif-reset').click();
    await expect(dialog(page).locator('#whatif-total-diff')).toHaveText('차이 없음');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect(open).toBeFocused();
  });

  test('계급정년이 있는 직종: 승진하면 끝나는 날을 승진한 계급으로 다시 본다', async ({
    page,
  }, info) => {
    await openPaused(page, POLICE, { payday: 20 });
    await openWhatIf(page);
    const d = dialog(page);
    await expect(d.locator('#whatif-base-line')).toHaveText('2034년 6월 30일까지 · 승진 없이');
    await fillMonth(page, '다음 승진 달', '2028', '01');
    await expect(d.locator('#whatif-alt-line')).toHaveText(
      '2039년 6월 30일까지 · 2028년 1월에 총경 승진',
    );
    await expect(d.locator('#whatif-promoted-retire')).toContainText('2039년 6월 30일');
    await expect(d.locator('#whatif-monthly')).toContainText('+602,200원');
    await expect(d.locator('#whatif-paydays-diff')).toContainText('+60번');
    await expect(d).not.toContainText(/승진해야|이득|손해|유리|불리/);
    await shot(page, 'police', info.project.name);
  });

  test("승진 규정이 '해당 없음'인 교원: 승진 칸을 막고 사유, 퇴직 달은 바꿀 수 있다", async ({
    page,
  }, info) => {
    await openPaused(page, TEACHER);
    await openWhatIf(page);
    const d = dialog(page);
    await expect(page.getByLabel('다음 승진 달 연도')).toHaveCount(0);
    await expect(d.locator('#whatif-promote-closed')).toContainText('해당 없음');
    await expect(d.locator('#whatif-promote-closed')).toContainText('승진 시 호봉');
    await fillMonth(page, '퇴직 달(임시)', '2040', '02');
    await expect(d.locator('#whatif-alt-line')).toHaveText('2040년 2월 29일까지 · 승진 없이');
    await expect(d.locator('#whatif-paydays-diff')).toContainText('−');
    await shot(page, 'teacher', info.project.name);
  });
});
