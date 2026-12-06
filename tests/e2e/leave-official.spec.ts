/**
 * #47 기관 부여 일수와 자동 계산(docs/PLAN.md 부록 W). 사람은 가명·합성 값이다.
 * 첫 입력(한 번에 쓰기·말을 거는 방식)의 선택 칸 → 홈·연가 장부 → 새로 고침·임용정보 패키지 왕복 → 자동으로 되돌리기,
 * 다음 해에는 넣은 값을 옮기지 않는 것까지 본다. 넓은 화면 프로젝트에서만 돈다(조작은 키보드·누르기 모두 쓴다).
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  fillDate,
  makeSeedV7,
  openApp,
  PACKAGE_OPEN,
  startForm,
  storedData,
  tick,
  wakeEgg,
} from './helpers.ts';

const SHOTS = process.env.LEAVE47_SHOTS ?? '';
async function shot(page: Page, name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
}

/** 가명 '나합성': 2022-09-01 임용 → 2026-11-25 기준 재직 4년 2개월, 자동 17일 */
function seed(grantDays?: number): string {
  const env = JSON.parse(makeSeedV7({ nickname: '나합성', hireDate: '2022-09-01' })) as {
    data: { leave: { grantOverrideHours: Record<string, number> } };
  };
  env.data.leave.grantOverrideHours = grantDays === undefined ? {} : { '2026': grantDays * 8 };
  return JSON.stringify(env);
}

const tab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: '화면 이동' }).getByRole('link', { name });

function tempFile(name: string, content: string): string {
  const path = join(mkdtempSync(join(tmpdir(), 'hobong-e2e-')), name);
  writeFileSync(path, content);
  return path;
}

test.describe('기관 부여 일수(#47)', () => {
  test('한 번에 쓰기: 선택 칸에 20일을 넣으면 홈과 연가 장부가 같은 값을 쓰고, 새로 고침·패키지 왕복 뒤에도 남는다', async ({
    page,
  }) => {
    await openApp(page);
    await startForm(page);
    await page.getByLabel('닉네임').fill('나합성');
    await fillDate(page, '생년월일', '1994-05-20');
    await fillDate(page, '임용일', '2022-09-01');
    await page.getByLabel('현재 직급').selectOption('7');
    await page.getByLabel('현재 호봉', { exact: true }).fill('6');
    await fillDate(page, '다음 승급일', '2027-03-01');

    const box = page.locator('#pf-leave-grant-box');
    await expect(box).toContainText('올해 연가 (선택)');
    await expect(box).toContainText('자동 계산하면 올해 연가는 17일이에요.');
    // 기본은 넣지 않음: 칸이 없고 [기관 부여 일수 넣기]만 있다
    await expect(box.getByRole('textbox')).toHaveCount(0);
    await box.getByRole('button', { name: '기관 부여 일수 넣기' }).click();
    const field = page.getByRole('textbox', { name: '기관 부여 일수' });
    // 누른 단추가 사라지므로 새 칸으로 포커스가 간다(자동 값으로 채워 둔다)
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('17');
    await field.fill('20');
    await expect(box).toContainText('기관 부여 20일 · 자동 계산 17일');
    await expect(box).toContainText('2026년에만 써요.');
    await shot(page, 'form-leave-grant');

    await wakeEgg(page);
    await expect(page.getByRole('heading', { name: '상태창' })).toBeVisible();
    expect((await storedData(page))?.leave.grantOverrideHours).toEqual({ '2026': 160 });

    const mini = page.locator('#leave-mini');
    await expect(mini).toContainText('/ 20일');
    await expect(mini.locator('#leave-mini-grant')).toContainText('자동 계산 17일');
    await shot(page, 'home-leave-mini');

    await tab(page, '연가').click();
    const summary = page.locator('#leave-summary');
    await expect(summary).toContainText('20일');
    await expect(summary).toContainText('(직접 넣은 값)');
    await expect(page.locator('#leave-auto-row')).toContainText('17일');
    await expect(page.locator('#leave-auto-row')).toContainText('넣은 값이 3일 더 많아요');

    // 새로 고쳐도 같다
    await page.reload();
    await page.goto(page.url().split('#')[0] + '#leave');
    await tick(page);
    await expect(page.locator('#leave-auto-row')).toContainText('17일');
    await expect(summary).toContainText('(직접 넣은 값)');

    // 임용정보 패키지 왕복: 내려받기 → 모두 지우기 → 불러오기
    await tab(page, '설정').click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '패키지 내려받기' }).click(),
    ]);
    const text = readFileSync(await download.path(), 'utf8');
    expect(JSON.parse(text).data.leave.grantOverrideHours).toEqual({ '2026': 160 });
    const file = tempFile(download.suggestedFilename(), text);
    await page.getByRole('button', { name: '모두 지우고 처음부터' }).click();
    await page.getByRole('dialog').getByRole('button', { name: '모두 지우기' }).click();
    await expect(page.getByRole('button', { name: '새로 시작' })).toBeVisible();
    await page.getByRole('button', { name: PACKAGE_OPEN }).click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('dialog').getByRole('button', { name: '파일 고르기' }).click();
    await (await chooser).setFiles(file);
    await page.getByRole('dialog').getByRole('button', { name: '불러오기', exact: true }).click();
    await tick(page, 6000);
    expect((await storedData(page))?.leave.grantOverrideHours).toEqual({ '2026': 160 });
    await expect(page.locator('#leave-mini')).toContainText('/ 20일');
    await tab(page, '연가').click();
    await expect(page.locator('#leave-auto-row')).toContainText('17일');
  });

  test('말을 거는 방식: 확인 단계에서 건너뛰면(기본) 자동 계산, 넣었다가 [자동 계산으로 둘게요]도 된다', async ({
    page,
  }) => {
    await openApp(page);
    await page.getByRole('button', { name: '새로 시작' }).click();
    await page.getByRole('button', { name: '시작할게요' }).click();
    const next = page.getByRole('button', { name: '다음', exact: true });
    const bubble = page.locator('#welcome-talk .bubble');
    await page.getByRole('textbox', { name: '뭐라고 불러 드릴까요?' }).fill('나합성');
    await next.click();
    await fillDate(page, '생년월일', '1994-05-20');
    await next.click();
    await fillDate(page, '임용일', '2022-09-01');
    await next.click();
    await expect(bubble).toContainText('어떤 직종이에요?');
    await next.click();
    await expect(bubble).toContainText('어느 봉급표를 쓰세요?');
    await next.click();
    await expect(bubble).toContainText('직렬도 골라 볼까요?');
    await page.getByRole('button', { name: '건너뛰기' }).click();
    await expect(bubble).toContainText('골라 주세요');
    await next.click();
    await expect(bubble).toContainText('임용 전에 군 복무를 한 적이 있어요?');
    await page.getByRole('button', { name: '건너뛰기' }).click();
    await page.getByLabel('현재 호봉', { exact: true }).fill('6');
    await next.click();
    await fillDate(page, '다음 승급일', '2027-03-01');
    await next.click();
    await expect(bubble).toContainText('월급날은 며칠이에요?');
    await next.click();
    await expect(
      page.getByRole('heading', { level: 1, name: '이대로 깨워 볼까요?' }),
    ).toBeFocused();

    const box = page.locator('#tk-leave-grant-box');
    await expect(box).toContainText('자동 계산하면 올해 연가는 17일이에요.');
    // 키보드로: [기관 부여 일수 넣기] → 칸 → [자동 계산으로 둘게요] → 처음 단추로 돌아온다
    const open = box.getByRole('button', { name: '기관 부여 일수 넣기' });
    await open.focus();
    await page.keyboard.press('Enter');
    const field = page.getByRole('textbox', { name: '기관 부여 일수' });
    await expect(field).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await field.fill('19');
    await expect(box).toContainText('기관 부여 19일 · 자동 계산 17일');
    await shot(page, 'talk-leave-grant');
    await box.getByRole('button', { name: '자동 계산으로 둘게요' }).click();
    await expect(open).toBeFocused();
    await expect(box.getByRole('textbox')).toHaveCount(0);

    await wakeEgg(page);
    await expect(page.getByRole('heading', { name: '상태창' })).toBeVisible();
    expect((await storedData(page))?.leave.grantOverrideHours).toEqual({});
    await expect(page.locator('#leave-mini')).toContainText('/ 17일');
    await expect(page.locator('#leave-mini-grant')).toHaveCount(0);
  });

  test('연가 화면: 자동 계산의 근거와 반영하지 않는 것을 보이고, [기관 부여 일수 넣기] → 저장 → [자동 계산으로 되돌리기]', async ({
    page,
  }) => {
    await openApp(page, { seed: seed(), hash: 'leave' });
    const summary = page.locator('#leave-summary');
    await expect(summary).toContainText('(재직기간으로 계산)');
    await expect(page.locator('#leave-auto-row')).toHaveCount(0);

    // 근거는 접혀 있고 키보드로 펼친다
    const basis = page.locator('#leave-basis');
    const toggle = basis.locator('summary');
    await expect(toggle).toContainText('자동 계산 근거와 차이가 날 수 있는 까닭');
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(basis).toHaveAttribute('open', '');
    await expect(basis).toContainText('연가 재직기간 4년 2개월');
    await expect(basis).toContainText('4년 이상 5년 미만 구간 17일');
    await expect(basis).toContainText('2027. 9. 1.부터는 5년 이상 6년 미만 구간 20일');
    const gaps = basis.locator('#leave-basis-gaps li');
    await expect(gaps).toHaveCount(5);
    await expect(basis).toContainText('가산 연가');
    await expect(basis).toContainText('휴직');
    await expect(basis).toContainText('이런 차이가 있을 수 있어요');
    const box = await toggle.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    await shot(page, 'leave-basis');

    await basis.getByRole('button', { name: '기관 부여 일수 넣기' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(
      '2026년에만 써요. 다음 해에는 다시 재직기간으로 자동 계산해요.',
    );
    await dialog.getByLabel('일', { exact: true }).fill('20');
    await expect(dialog.locator('#grant-compare')).toHaveText(
      '넣는 값 20일 · 자동 계산 17일 (넣은 값이 3일 더 많아요)',
    );
    await shot(page, 'leave-grant-dialog');
    await dialog.getByRole('button', { name: '저장' }).click();
    await expect(summary).toContainText('(직접 넣은 값)');
    await expect(page.locator('#leave-auto-row')).toContainText('17일');
    expect((await storedData(page))?.leave.grantOverrideHours).toEqual({ '2026': 160 });

    // 연가보상비 어림의 띠는 넣은 값을 그대로 두어도 된다고 함께 말한다
    const band = page.locator('#leave-comp-override');
    await expect(band).toContainText('인사기록의 부여 일수를 그대로 넣었거나');
    await shot(page, 'leave-official');

    // 홈 연가 창도 같은 값
    await tab(page, '홈').click();
    await expect(page.locator('#leave-mini')).toContainText('/ 20일');
    await expect(page.locator('#leave-mini-grant')).toContainText('자동 계산 17일');

    await tab(page, '연가').click();
    await summary.getByRole('button', { name: '부여 일수 고치기' }).click();
    await page.getByRole('dialog').getByRole('button', { name: '자동 계산으로 되돌리기' }).click();
    await expect(summary).toContainText('(재직기간으로 계산)');
    await expect(page.locator('#leave-auto-row')).toHaveCount(0);
    expect((await storedData(page))?.leave.grantOverrideHours).toEqual({});
  });

  test('다음 해에는 전년도에 넣은 값을 옮기지 않고 자동 계산으로 센다(저장값은 그대로)', async ({
    page,
  }) => {
    await openApp(page, { seed: seed(20), hash: 'leave', time: '2027-01-04T10:30:00+09:00' });
    const summary = page.locator('#leave-summary');
    await expect(summary).toContainText('2027년');
    await expect(summary).toContainText('(재직기간으로 계산)');
    await expect(summary).toContainText('17일');
    await expect(page.locator('#leave-auto-row')).toHaveCount(0);
    // 9월 1일부터 늘어나는 안내는 자동 계산일 때만 나온다
    await expect(summary).toContainText('2027. 9. 1.');
    expect((await storedData(page))?.leave.grantOverrideHours).toEqual({ '2026': 160 });
  });
});
