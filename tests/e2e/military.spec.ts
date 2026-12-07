/**
 * #34 임용 전 군 복무와 호봉: 호봉 어림 도우미(첫 입력 말 걸기·한 번에 쓰기·내 정보), '잘 모르겠어요' 지킴,
 * 연가·정근수당 반영, 홈 한 줄(기간·'군' 없이, 승진했으면 없음).
 *
 * 시계는 2026-11-27 로 고정한다(설계서의 예시 인물: 2026-03-02 9급 임용, 임용 전 현역병 1년 9개월).
 * MILITARY_SHOTS=<폴더> 를 주면 흐름마다 360·1280px 스크린샷을 그 폴더에 남긴다(직접 눈으로 보려고).
 */
import { expect, test, type Page } from '@playwright/test';
import { collectErrors, fillDate, makeSeedV7, openApp, storedData, tick } from './helpers.ts';

const TIME = '2026-11-27T10:30:00+09:00';
const SHOTS = process.env.MILITARY_SHOTS;
const next = (page: Page) => page.getByRole('button', { name: '다음', exact: true });
const bubble = (page: Page) => page.locator('#welcome-talk .bubble');

/** 스크린샷(MILITARY_SHOTS 가 있을 때만). 좁은 화면에서도 가로로 넘치지 않는지 함께 본다 */
async function shot(page: Page, name: string): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${name}: 가로 넘침`).toBeLessThanOrEqual(1);
  if (!SHOTS) return;
  const size = page.viewportSize() ?? { width: 1280, height: 900 };
  // 대화상자는 그 안에서 스크롤되므로 화면을 길게 늘려 한 장에 담는다
  const dialog = page.getByRole('dialog');
  if (await dialog.isVisible()) {
    await page.setViewportSize({ width: size.width, height: 3600 });
    await dialog.screenshot({ path: `${SHOTS}/${name}-${size.width}.png` });
    await page.setViewportSize(size);
    return;
  }
  await page.screenshot({ path: `${SHOTS}/${name}-${size.width}.png`, fullPage: true });
}

/** 말을 거는 첫 입력에서 호봉 질문까지(일반직 별표 3·9급, 임용 2026-03-02) */
async function talkToStep(page: Page, enterMilitary = false): Promise<void> {
  await page.getByRole('button', { name: '새로 시작' }).click();
  await page.getByRole('button', { name: '시작할게요' }).click();
  await page.getByRole('textbox', { name: '뭐라고 불러 드릴까요?' }).fill('김주무관');
  await next(page).click();
  await fillDate(page, '생년월일', '2000-05-05');
  await next(page).click();
  await fillDate(page, '임용일', '2026-03-02');
  await next(page).click();
  await expect(bubble(page)).toContainText('어떤 직종이에요?');
  await next(page).click();
  await expect(bubble(page)).toContainText('어느 봉급표를 쓰세요?');
  await next(page).click();
  await expect(bubble(page)).toContainText('직렬도 골라 볼까요?');
  await page.getByRole('button', { name: '건너뛰기' }).click();
  await expect(bubble(page)).toContainText('골라 주세요');
  await next(page).click();
  await expect(bubble(page)).toContainText('임용 전에 군 복무를 한 적이 있어요?');
  if (enterMilitary) {
    const field = page.locator('#tk-prior');
    await field.getByRole('radio', { name: '현역병·상근예비역' }).click();
    await field.getByLabel('년', { exact: true }).fill('1');
    await field.getByLabel('개월', { exact: true }).fill('9');
    await next(page).click();
  } else {
    await page.getByRole('button', { name: '건너뛰기' }).click();
  }
  await expect(bubble(page)).toContainText('지금 몇 호봉이에요?');
}

/** 다음 승급일 → 월급날 → 확인 → 알 깨우기 → 홈 */
async function talkFinish(page: Page): Promise<void> {
  await next(page).click();
  await expect(bubble(page)).toContainText('월급날은 며칠이에요?');
  await next(page).click();
  await expect(page.getByRole('heading', { level: 1, name: '이대로 깨워 볼까요?' })).toBeVisible();
  await page.getByRole('button', { name: '알 깨우기' }).click();
  await page.getByRole('button', { name: '건너뛰기' }).click();
  await page.getByRole('button', { name: '바로 시작하기' }).click();
  await tick(page, 3500);
  await expect(page.getByRole('heading', { name: '상태창' })).toBeVisible();
}

const go = (page: Page, name: '홈' | '연가' | '설정') =>
  page.getByRole('navigation', { name: '화면 이동' }).getByRole('link', { name }).click();

async function openSettingsEdit(page: Page): Promise<void> {
  await go(page, '설정');
  await page.locator('#set-profile').getByRole('button', { name: '고치기' }).click();
  await expect(page.getByRole('dialog', { name: '내 정보 고치기' })).toBeVisible();
}

test.describe('호봉 어림 도우미(#34)', () => {
  test('독립 군 복무 질문에서 기록한 기간과 직접 입력한 호봉을 중복 산입하지 않는다', async ({
    page,
  }) => {
    await openApp(page, { time: TIME });
    await talkToStep(page, true);
    await expect(page.locator('#talk-ack')).toContainText(/복무 기록/);
    await page.getByRole('button', { name: '이전 질문' }).click();
    const field = page.locator('#tk-prior');
    await expect(field.getByLabel('년', { exact: true })).toHaveValue('1');
    await expect(field.getByLabel('개월', { exact: true })).toHaveValue('9');
    await next(page).click();
    await page.getByLabel('현재 호봉', { exact: true }).fill('3');
    await next(page).click();
    await fillDate(page, '다음 승급일', '2027-07-01');
    await talkFinish(page);
    expect((await storedData(page))?.profile).toMatchObject({
      step: 3,
      nextStepDate: '2027-07-01',
      priorService: { kind: 'enlisted', months: 21, days: 0 },
    });
  });

  test('군 복무 신규 9급: 말을 거는 첫 입력에서 어림해 넣으면 3호봉·다음 승급 2027. 7. 1.이고, 연가·정근에도 반영된다', async ({
    page,
    browserName,
  }) => {
    // 첫 입력부터 수정·재계산까지 이어지는 긴 시나리오의 WebKit 실행 예산만 늘린다.
    if (browserName === 'webkit') test.setTimeout(60_000);
    const errors = collectErrors(page);
    await openApp(page, { time: TIME });
    await talkToStep(page);
    await page.getByRole('button', { name: '몰라요, 같이 어림해요' }).click();
    const helper = page.locator('#tk-helper-box');
    await expect(helper.getByRole('radio', { name: '다녀왔어요', exact: true })).toBeFocused();
    await helper.getByRole('radio', { name: '다녀왔어요', exact: true }).click();
    await helper.getByRole('radio', { name: '현역병·상근예비역' }).click();
    await helper.getByLabel('년', { exact: true }).fill('1');
    await helper.getByLabel('개월', { exact: true }).fill('9');
    const result = page.locator('#tk-helper-result');
    await expect(result).toContainText('임용일(2026년 3월 2일)에 2호봉으로 시작했을 거예요');
    await expect(result).toContainText(
      '1년을 넘는 9개월은 다음 승급기간에 들어가서, 첫 승급은 2026년 7월 1일이었을 거예요',
    );
    await expect(result).toContainText('오늘은 3호봉, 다음 승급은 2027년 7월 1일로 어림돼요');
    await expect(result).toContainText('공식 호봉은 인사기록·급여명세서가 기준이에요');
    await expect(result).toContainText('군 복무 기간은 연가·정근수당 계산에도 써요');
    // 어림을 단정하지 않는다
    await expect(result).not.toContainText('첫 승급은 2026년 7월 1일이에요');
    await shot(page, 'talk-helper-army');
    await result.getByRole('button', { name: '이걸로 넣을게요' }).click();
    await expect(bubble(page)).toContainText('다음 승급일은 언제예요?');
    await expect(page.locator('#tk-helper-filled')).toContainText(
      '도우미가 2027년 7월 1일로 채웠어요',
    );
    await expect(page.locator('#tk-guess')).toHaveCount(0);
    await talkFinish(page);

    const data = await storedData(page);
    expect(data?.profile).toMatchObject({
      step: 3,
      nextStepDate: '2027-07-01',
      priorService: { kind: 'enlisted', months: 21, days: 0 },
    });
    // 홈: 기간과 '군'이라는 말 없이 한 줄
    const growth = page.locator('#growth');
    await expect(page.locator('#growth-step-why')).toHaveText(
      '임용 1년 차인데 3호봉인 까닭 · 임용 전 경력이 호봉에 들어갔을 거예요(임용일로만 세면 1호봉).',
    );
    await expect(growth).toContainText('2027. 7. 1.');
    const home = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    expect(home).not.toMatch(/군 복무|1년 9개월|21개월/);
    expect(home).not.toContain('군');
    // 지갑의 정근수당(2027년 1월): 근무연수 2년 · 20%
    await expect(page.locator('#wallet')).toContainText(
      '봉급의 20% (근무연수 2년 · 임용 전 경력 포함)',
    );
    await shot(page, 'home-army');

    // 연가: 15일 구간 × 10/12 = 13일, 근거 줄에 '(임용 전 군 복무 포함)'(기간은 쓰지 않는다)
    await go(page, '연가');
    await expect(page.locator('#leave-credit')).toContainText(
      '재직기간 2년 5개월 25일(임용 전 군 복무 포함) · 1년 이상 3년 미만 15일 · 올해 근무 10개월이라 13일',
    );
    await expect(page.locator('#leave-credit')).not.toContainText('1년 9개월');
    await shot(page, 'leave-army');

    // 내 정보: 기간이 보이고, 고칠 때 틀린 날(2027. 4. 1.)로 채우기를 권하지 않는다
    await openSettingsEdit(page);
    await expect(page.locator('#set-prior')).toContainText('현역병·상근예비역 · 1년 9개월');
    const dialog = page.getByRole('dialog', { name: '내 정보 고치기' });
    await expect(dialog.getByText('2027년 4월 1일')).toHaveCount(0);
    await expect(dialog.locator('#pf-step-note')).toHaveCount(0);
    await dialog.getByText('이 기간을 어디에 쓰나요?').click();
    await expect(dialog.locator('#pf-prior-usage')).toContainText('정근수당 지급률');
    await shot(page, 'settings-army');
    // 군 복무를 지우면 연가 13 → 9, 정근 20% → 10%, 홈 한 줄이 사라지고 지킴 줄이 보인다
    await dialog.getByRole('radio', { name: '없음·말하지 않음' }).click();
    await expect(dialog.locator('#pf-step-note')).toContainText('임용일로만 세면 1호봉이에요');
    await expect(dialog.locator('#pf-guess')).toHaveCount(0);
    await expect(dialog.locator('#pf-guess-guard')).toContainText(
      '넣은 호봉이 임용일로만 센 어림(1호봉)보다 높아요',
    );
    await dialog.getByRole('button', { name: '저장' }).click();
    await expect(dialog).toBeHidden();
    expect((await storedData(page))?.profile.priorService).toBeNull();
    await go(page, '연가');
    await expect(page.locator('#leave-credit')).toHaveCount(0);
    const leaveSummary = page.locator('#leave-summary');
    await expect(leaveSummary.locator('.big')).toHaveText('9일 0시간');
    await expect(
      leaveSummary.locator('dl .kv').filter({ has: page.getByText('부여', { exact: true }) }),
    ).toContainText('9일');
    await go(page, '홈');
    await expect(page.locator('#growth-step-why')).toHaveCount(0);
    await expect(page.locator('#wallet')).toContainText('봉급의 10% (근무연수 0년)');
    expect(errors).toEqual([]);
  });

  test('군 경력 없음: "안 다녀왔어요"면 1호봉 시작·다음 승급 2027. 4. 1.이고 홈 한 줄이 없다', async ({
    page,
  }) => {
    await openApp(page, { time: TIME });
    await talkToStep(page);
    await page.getByRole('button', { name: '몰라요, 같이 어림해요' }).click();
    const helper = page.locator('#tk-helper-box');
    await helper.getByRole('radio', { name: '안 다녀왔어요', exact: true }).click();
    const result = page.locator('#tk-helper-result');
    await expect(result).toContainText(
      '인정받은 다른 경력이 없다면 임용일(2026년 3월 2일)에 1호봉으로 시작했을 거예요',
    );
    await expect(result).toContainText('첫 승급은 2027년 4월 1일일 거예요');
    await expect(result).not.toContainText('군 복무 기간은');
    await shot(page, 'talk-helper-none');
    await result.getByRole('button', { name: '이걸로 넣을게요' }).click();
    await expect(page.locator('#tk-helper-filled')).toContainText('2027년 4월 1일');
    await talkFinish(page);
    expect((await storedData(page))?.profile).toMatchObject({
      step: 1,
      nextStepDate: '2027-04-01',
      priorService: null,
    });
    await expect(page.locator('#growth-step-why')).toHaveCount(0);
    await shot(page, 'home-none');
  });

  test('재직 중 입대 후 복직: 군 복무 칸에 넣지 말라고 알리고, 도우미는 임용일로만 센 일정(8호봉·2027. 11. 1.)을 채운다', async ({
    page,
  }) => {
    // 2019-10-03 임용, 병역휴직 뒤 복직. 승급일은 휴직하지 않았을 때와 같다(업무지침 예시)
    await openApp(page, {
      time: TIME,
      seed: makeSeedV7(
        {
          hireDate: '2019-10-03',
          rankDate: '2019-10-03',
          step: 8,
          nextStepDate: '2027-11-01',
          stepAsOf: '2026-11-26',
        },
        {},
      ),
      hash: 'settings',
    });
    await openSettingsEdit(page);
    const dialog = page.getByRole('dialog', { name: '내 정보 고치기' });
    await dialog.getByRole('radio', { name: '현역병·상근예비역' }).click();
    await expect(dialog.locator('#pf-prior-hint')).toContainText(
      '재직 중에 입대(병역휴직)했다면 넣지 마세요',
    );
    await dialog.getByRole('radio', { name: '없음·말하지 않음' }).click();
    await dialog.getByText('호봉 어림 도우미', { exact: true }).click();
    const result = dialog.locator('#pf-helper-result');
    await expect(result).toContainText('오늘은 8호봉, 다음 승급은 2027년 11월 1일로 어림돼요');
    await shot(page, 'settings-reenlist');
    await result.getByRole('button', { name: '호봉·다음 승급일 채우기' }).click();
    await expect(dialog.getByLabel('현재 호봉', { exact: true })).toBeFocused();
    await expect(dialog.getByLabel('현재 호봉', { exact: true })).toHaveValue('8');
    await dialog.getByRole('button', { name: '저장' }).click();
    await expect(dialog).toBeHidden();
    expect((await storedData(page))?.profile).toMatchObject({
      nextStepDate: '2027-11-01',
      priorService: null,
    });
  });

  test('승진한 사람: 홈 한 줄과 내 정보의 "임용일로만 세면" 줄이 없고, 도우미는 다음 승급일만 제안한다', async ({
    page,
  }) => {
    // 2020-03-02 9급 임용·현역병 3년·두 번 승진(지금 7급 8호봉)
    await openApp(page, {
      time: TIME,
      seed: makeSeedV7(
        {
          hireDate: '2020-03-02',
          rank: '7',
          rankDate: '2025-03-01',
          step: 8,
          nextStepDate: '2027-03-01',
          stepAsOf: '2026-11-26',
        },
        { priorService: { kind: 'enlisted', months: 36, days: 0 } },
      ),
    });
    await expect(page.getByRole('heading', { name: '상태창' })).toBeVisible();
    await expect(page.locator('#growth-step-why')).toHaveCount(0);
    await shot(page, 'home-promoted');
    await openSettingsEdit(page);
    const dialog = page.getByRole('dialog', { name: '내 정보 고치기' });
    await expect(dialog.locator('#pf-step-note')).toHaveCount(0);
    await dialog.getByText('호봉 어림 도우미', { exact: true }).click();
    await expect(dialog.locator('#pf-helper-result')).toContainText(
      '승진할 때 호봉이 한 칸 줄어서(별표 28) 도우미가 지금 호봉을 셈하지 못해요',
    );
    await expect(
      dialog.locator('#pf-helper-result').getByRole('button', { name: '다음 승급일 채우기' }),
    ).toBeVisible();
    await shot(page, 'settings-promoted');
  });

  test('부사관·장교에 병 복무도 있으면 준비 중, 산업기능요원 등은 연가·정근에 들어가지 않는다고 알린다', async ({
    page,
  }) => {
    await openApp(page, {
      time: TIME,
      seed: makeSeedV7({
        hireDate: '2026-03-02',
        rankDate: '2026-03-02',
        step: 1,
        nextStepDate: '2027-04-01',
      }),
    });
    await openSettingsEdit(page);
    const dialog = page.getByRole('dialog', { name: '내 정보 고치기' });
    await dialog.getByRole('radio', { name: '부사관·장교' }).click();
    await expect(dialog.locator('#pf-prior-cadre')).toContainText('후보생 기간은 빼고');
    await dialog.getByLabel('년', { exact: true }).first().fill('4');
    await dialog.getByText('호봉 어림 도우미', { exact: true }).click();
    await expect(dialog.locator('#pf-helper-result')).toContainText(
      '임용일(2026년 3월 2일)에 5호봉',
    );
    await dialog
      .locator('#pf-helper-box')
      .getByRole('radio', { name: '네, 병 복무도 있어요' })
      .click();
    await expect(dialog.locator('#pf-helper-box')).toContainText('호봉 어림');
    await expect(dialog.locator('#pf-helper-box')).toContainText('준비 중');
    await dialog.getByRole('radio', { name: '산업기능요원·전문연구요원 등' }).click();
    await dialog.getByText('이 기간을 어디에 쓰나요?').click();
    await expect(dialog.locator('#pf-prior-usage [data-usage="excluded"]')).toHaveCount(2);
    await shot(page, 'settings-cadre-special');
  });
});
