/**
 * #56 명세서 본봉으로 내 호봉 맞춰 보기(내 정보 고치기의 접힌 상자). 금액은 data/2026.json 에서 읽는다.
 * SLIP_SHOTS=<폴더> 를 주면 1280·360px 스크린샷을 남긴다(눈으로 보려고).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { makeSeed, openApp, ROOT, storedData, tick } from './helpers.ts';

const SHOTS = process.env.SLIP_SHOTS;
const data = JSON.parse(readFileSync(join(ROOT, 'data', '2026.json'), 'utf8')) as {
  salary: { table: Record<string, number[]> };
};
const amount = (column: string, step: number) => data.salary.table[column]?.[step - 1] as number;
const comma = (n: number) => n.toLocaleString('en-US');

async function openSlip(page: Page) {
  await openApp(page, { seed: makeSeed(), hash: 'settings' });
  for (let i = 0; i < 3 && (await page.getByRole('dialog').count()) > 0; i += 1) {
    await page.getByRole('dialog').getByRole('button').last().click();
    await tick(page);
  }
  await page.locator('#set-profile').getByRole('button', { name: '고치기' }).click();
  const form = page.getByRole('dialog', { name: '내 정보 고치기' });
  await form.locator('#pf-slip summary').click();
  return form;
}

/** 누를 수 있는 상자의 짧은 변(::before/::after 를 absolute 로 바깥까지 넓힌 만큼 더한다) */
function touchSize(el: Element): number {
  let reach = 0;
  for (const pe of ['::before', '::after']) {
    const s = getComputedStyle(el, pe);
    if (s.content === 'none' || s.position !== 'absolute') continue;
    const v = [s.top, s.right, s.bottom, s.left].map((x) => parseFloat(x) || 0);
    reach = Math.max(reach, -Math.min(...v));
  }
  const r = el.getBoundingClientRect();
  return Math.min(r.width, r.height) + 2 * reach;
}

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: width === 360 ? 760 : 900 });
    await page.locator('#pf-slip').scrollIntoViewIfNeeded();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `${name} ${width}px 가로 넘침`).toBeLessThanOrEqual(0);
    await page.screenshot({ path: join(SHOTS, `slip-${name}-${width}.png`) });
  }
}

test.describe('명세서 본봉으로 맞춰 보기(#56)', () => {
  test('같은 금액이면 묶어 보이고, 현재 직급의 한 칸이면 [N호봉 넣기]로 호봉 칸만 채운다', async ({
    page,
  }) => {
    const form = await openSlip(page);
    const input = form.getByLabel('명세서 본봉');
    // 쉼표·원을 붙여 넣고 Enter: 폼이 제출되지 않고 찾아본다
    await input.fill(`${comma(amount('9', 7))}원`);
    await input.press('Enter');
    await expect(form).toBeVisible();
    const result = form.locator('#pf-slip-result');
    await expect(result).toContainText('일반직 9급 7호봉과 같아요.');
    await expect(result).toContainText('같은 칸: 지방 일반직 9급 7호봉, 외무 1등급 7호봉');
    await expect(form.locator('#pf-slip-box [role="status"]')).toContainText(
      '일반직 9급 7호봉과 같아요.',
    );
    await shot(page, 'exact');
    const apply = form.getByRole('button', { name: '7호봉 넣기' });
    // 누르는 영역(::after 로 테두리까지 넓힌 것 포함)이 44px 이상(responsive.spec 의 셈과 같다)
    expect(await apply.evaluate(touchSize)).toBeGreaterThanOrEqual(43.5);
    expect(
      await form.getByRole('button', { name: '맞춰 보기' }).evaluate(touchSize),
    ).toBeGreaterThanOrEqual(43.5);
    expect(await form.getByLabel('명세서 본봉').evaluate(touchSize)).toBeGreaterThanOrEqual(43.5);
    await apply.click();
    await expect(form.getByLabel('현재 호봉', { exact: true })).toHaveValue('7');
    await expect(form.getByLabel('현재 호봉', { exact: true })).toBeFocused();
    // 넣은 금액은 어디에도 저장하지 않는다(폼을 저장하기 전에도, 저장본에도)
    const stored = JSON.stringify(await storedData(page));
    expect(stored).not.toContain(String(amount('9', 7)));
    expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain(
      String(amount('9', 7)),
    );
  });

  test('234만 5600원 꼴도 읽고, 다른 직급의 칸이면 넣지 않고 알린다', async ({ page }) => {
    const form = await openSlip(page);
    const won = amount('8', 3);
    const man = `${Math.floor(won / 10_000)}만 ${won % 10_000}원`;
    await form.getByLabel('명세서 본봉').fill(man);
    await form.getByRole('button', { name: '맞춰 보기' }).click();
    await expect(form.locator('#pf-slip-result')).toContainText('일반직 8급 3호봉과 같아요.');
    await expect(form.locator('#pf-slip-other-rank')).toContainText(
      '일반직에서는 일반직 8급 칸이에요',
    );
    await expect(form.getByRole('button', { name: /호봉 넣기/ })).toHaveCount(0);
    await expect(form.getByLabel('현재 호봉', { exact: true })).toHaveValue('5');
  });

  test('같은 금액이 없으면 가장 가까운 칸과 차이를 참고로 보인다', async ({ page }) => {
    const form = await openSlip(page);
    await form.getByLabel('명세서 본봉').fill(String(amount('9', 2) + 300));
    await form.getByRole('button', { name: '맞춰 보기' }).click();
    const result = form.locator('#pf-slip-result');
    await expect(result).toContainText('같은 금액의 칸은 없어요.');
    await expect(result).toContainText('가장 가까운 칸이에요(참고)');
    await expect(result).toContainText('일반직 9급 2호봉');
    await expect(result).toContainText('넣은 금액이 300원 더 많아요');
    await expect(form.getByRole('button', { name: /호봉 넣기/ })).toHaveCount(0);
    await shot(page, 'near');
  });

  test('읽을 수 없는 글자는 칸 아래에 알린다', async ({ page }) => {
    const form = await openSlip(page);
    const input = form.getByLabel('명세서 본봉');
    await input.fill('이백만');
    await input.press('Enter');
    await expect(form.locator('#pf-slip-problem')).toContainText('234만 5600원처럼');
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(form.locator('#pf-slip-result')).toHaveCount(0);
  });
});
