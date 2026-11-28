/**
 * #36 달력 파일로 받기: 홈 '다가오는 일정' → 대화상자 → 내려받은 .ics 를 독립 검사기로 다시 읽어
 * 문법(RFC 5545)·일정 수·날짜가 화면과 같은지, 금액·개인정보가 기본으로 빠지는지 본다.
 * 데스크톱(1280)과 휴대폰(360) 둘 다 돈다(playwright.config 의 mobileOnly).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { lintIcs, type LintResult } from '../unit/ics-lint.ts';
import { closeDialogs, collectErrors, makeSeed, openApp, tick } from './helpers.ts';

const SHOTS = process.env.ICS_SHOTS_DIR;

async function shot(page: Page, name: string, project: string) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${project}-${name}.png`) });
}

async function openHome(page: Page, extra: Record<string, unknown> = {}) {
  const seed = makeSeed({}, extra);
  await openApp(page, { seed });
  await tick(page, 2500);
  await closeDialogs(page);
}

function dialog(page: Page) {
  return page.getByRole('dialog', { name: '달력 파일로 받기' });
}

async function openExport(page: Page) {
  await page.locator('#upcoming').getByRole('button', { name: '달력 파일로 받기' }).click();
  await expect(dialog(page)).toBeVisible();
}

/** 받기 → 파일 이름·내용 */
async function download(
  page: Page,
): Promise<{ name: string; text: string; lint: LintResult; count: number }> {
  const button = dialog(page).getByRole('button', { name: /^일정 \d+개 받기$/ });
  const count = Number(/(\d+)/.exec((await button.textContent()) ?? '')?.[1]);
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
  const path = await file.path();
  const bytes = readFileSync(path);
  // 사람이 달력 앱으로 가져와 볼 견본(ICS_SHOTS_DIR 을 줄 때만)
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true });
    writeFileSync(join(SHOTS, `sample-${count}.ics`), bytes);
  }
  return {
    name: file.suggestedFilename(),
    text: bytes.toString('utf8'),
    lint: lintIcs(new Uint8Array(bytes)),
    count,
  };
}

/** formatKorean 의 '2027. 1. 1. (금)' → '2027-01-01' */
function ymdOf(text: string): string {
  const m = /(\d{4})\. (\d{1,2})\. (\d{1,2})\./.exec(text);
  if (!m) throw new Error(`날짜를 읽지 못했습니다: ${text}`);
  return `${m[1]}-${(m[2] as string).padStart(2, '0')}-${(m[3] as string).padStart(2, '0')}`;
}

test.describe('달력 파일로 받기(#36)', () => {
  test('기본으로 받은 파일: 문법이 맞고, 일정 수가 단추와 같고, 금액·닉네임이 없다', async ({
    page,
  }, info) => {
    const errors = collectErrors(page);
    const requests: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    await openHome(page);
    await page.locator('#upcoming').scrollIntoViewIfNeeded();
    await shot(page, 'home-upcoming', info.project.name);
    await openExport(page);
    // 처음 포커스는 첫 칸(월급날)
    await expect(dialog(page).getByRole('checkbox', { name: /월급날/ })).toBeFocused();
    await expect(dialog(page)).toContainText('구글·애플·마이크로소프트');
    await shot(page, 'dialog', info.project.name);

    const got = await download(page);
    expect(got.name).toBe('hobong-calendar-20261125.ics');
    expect(got.lint.errors).toEqual([]);
    expect(got.lint.calName).toBe('호봉 일정');
    expect(got.lint.events).toHaveLength(got.count);
    expect(got.count).toBeGreaterThan(12);
    // 앞으로 1년의 월급날 12번(25일, 주말·공휴일이면 앞당김 — 토·일에 떨어지지 않는다)
    const paydays = got.lint.events.filter((e) => e.uid.startsWith('payday-'));
    expect(paydays).toHaveLength(12);
    for (const e of paydays) {
      const dow = new Date(`${e.date}T00:00:00Z`).getUTCDay();
      expect(dow, e.date).not.toBe(0);
      expect(dow, e.date).not.toBe(6);
    }
    expect(paydays[0]?.date).toBe('2026-11-25');
    expect(got.text).not.toContain('김주무관');
    expect(got.text).not.toMatch(/\d원/);
    expect(got.text).not.toMatch(/\d+호봉|9급/);
    await expect(dialog(page).getByRole('status')).toContainText(
      'hobong-calendar-20261125.ics를 받았어요',
    );
    await shot(page, 'dialog-saved', info.project.name);

    expect(requests.filter((u) => !/^(file|data|blob):/.test(u))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('모든 묶음을 고르면 홈의 다가오는 일정이 같은 날짜로 모두 들어간다', async ({ page }) => {
    await openHome(page);
    const home = await page.locator('#upcoming ol.list li').evaluateAll((items) =>
      items.map((li) => ({
        title: li.querySelector('.title')?.textContent?.trim() ?? '',
        cap: li.querySelector('.cap')?.textContent ?? '',
      })),
    );
    expect(home.length).toBeGreaterThan(0);
    await openExport(page);
    for (const name of [/승진 요건/, /기념일/])
      await dialog(page).getByRole('checkbox', { name }).check();
    await dialog(page)
      .getByRole('checkbox', { name: /자세한 제목/ })
      .check();
    const got = await download(page);
    expect(got.lint.errors).toEqual([]);
    expect(got.lint.events).toHaveLength(got.count);
    for (const item of home) {
      const date = ymdOf(item.cap);
      expect(
        got.lint.events.some((e) => e.date === date && e.summary === item.title),
        `${item.title} ${date}`,
      ).toBe(true);
    }
  });

  test('금액 가리기가 켜져 있으면 금액 칸을 고를 수 없고 파일에도 금액이 없다', async ({
    page,
  }) => {
    const seed = JSON.parse(makeSeed()) as { data: { settings: Record<string, unknown> } };
    seed.data.settings.hideAmounts = true;
    await openApp(page, { seed: JSON.stringify(seed) });
    await tick(page, 2500);
    await closeDialogs(page);
    await openExport(page);
    const box = dialog(page).getByRole('checkbox', { name: /금액/ });
    await expect(box).toBeDisabled();
    await expect(dialog(page)).toContainText('금액 가리기가 켜져 있어 파일에도 금액을 넣지 않아요');
    await dialog(page).getByRole('radio', { name: '정년까지' }).click();
    const got = await download(page);
    expect(got.lint.errors).toEqual([]);
    expect(got.text).not.toMatch(/\d원|추정치/);
  });

  test('금액·알림을 켜면 봉급표 기준 추정치와 전날 오전 9시 알림이 들어간다', async ({ page }) => {
    await openHome(page);
    await openExport(page);
    await dialog(page).getByRole('checkbox', { name: /금액/ }).check();
    await dialog(page).getByRole('radio', { name: '전날 오전 9시' }).click();
    await dialog(page).getByRole('radio', { name: '앞으로 2년' }).click();
    await expect(dialog(page)).toContainText('2028년부터는 공휴일 자료가 아직 없어');
    const got = await download(page);
    expect(got.lint.errors).toEqual([]);
    const all = got.lint.events.map((e) => e.description).join('\n');
    expect(all).toMatch(/월 봉급 [\d,]+원\. 봉급표 기준 추정치예요/);
    expect(got.lint.events.every((e) => e.alarms[0]?.trigger === '-PT15H')).toBe(true);
    expect(got.lint.events.some((e) => e.summary === '월급날(공휴일 미반영)')).toBe(true);
  });

  test('키보드: 단추로 열고, 묶음을 모두 끄면 받기 단추가 막히고, Esc 로 닫으면 단추로 돌아온다', async ({
    page,
  }) => {
    await openHome(page);
    const open = page.locator('#upcoming').getByRole('button', { name: '달력 파일로 받기' });
    await open.focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeVisible();
    // 체크 칸은 Space 로 끈다
    const boxes = dialog(page).getByRole('checkbox', { checked: true });
    for (let n = await boxes.count(); n > 0; n -= 1) {
      await boxes.first().focus();
      await page.keyboard.press('Space');
    }
    await expect(dialog(page).getByRole('button', { name: '고른 일정이 없어요' })).toBeDisabled();
    // 누르는 영역 44px(체크 칸은 줄 전체, 칩·단추는 테두리까지 넓힌 영역 — app.css)
    for (const el of await dialog(page).locator('label.switch').all()) {
      const box = await el.boundingBox();
      if (box) expect(Math.round(box.height)).toBeGreaterThanOrEqual(44);
    }
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect(open).toBeFocused();
  });
});
