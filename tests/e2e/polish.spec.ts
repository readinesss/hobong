/**
 * #45 앱 전체 검수에서 나온 작은 것들(docs/PLAN.md 부록 V). 재현 절차를 그대로 따라가 고친 뒤의 모습을 본다.
 * 엔진에 기대지 않는다: 가짜 시계는 openApp 이 세우고, 크기·포커스·글자만 본다(기기 배율·엔진별 표기 없이).
 */
import { expect, test, type Page } from '@playwright/test';
import { fillDate, makeSeedV7, openApp, tick } from './helpers.ts';

const TIME = '2026-11-27T10:30:00+09:00';
const next = (page: Page) => page.getByRole('button', { name: '다음', exact: true });
const bubble = (page: Page) => page.locator('#welcome-talk .bubble');
const go = (page: Page, name: '홈' | '연가' | '설정') =>
  page.getByRole('navigation', { name: '화면 이동' }).getByRole('link', { name }).click();

/** 말을 거는 첫 입력에서 호봉 질문까지(일반직 별표 3·9급, 임용 2026-03-02) */
async function talkToStep(page: Page): Promise<void> {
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
  await page.getByRole('button', { name: '건너뛰기' }).click();
  await expect(bubble(page)).toContainText('지금 몇 호봉이에요?');
}

test.describe('첫 입력(#45)', () => {
  test('호봉 어림 도우미: 칩에서 Enter 로도 고르고, 바깥 질문은 넘어가지 않는다', async ({
    page,
  }) => {
    await openApp(page, { time: TIME });
    await talkToStep(page);
    await page.getByRole('button', { name: '몰라요, 같이 어림해요' }).click();
    const helper = page.locator('#tk-helper-box');
    const went = helper.getByRole('radio', { name: '다녀왔어요', exact: true });
    await expect(went).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(went).toHaveAttribute('aria-checked', 'true');
    // 고른 뒤 다음 물음(어떻게)이 펼쳐지고, 질문은 그대로 호봉이다
    const army = helper.getByRole('radio', { name: '현역병·상근예비역' });
    await expect(army).toBeVisible();
    await expect(bubble(page)).toContainText('지금 몇 호봉이에요?');
    await army.focus();
    await page.keyboard.press('Enter');
    await expect(army).toHaveAttribute('aria-checked', 'true');
    await expect(helper.getByLabel('년', { exact: true })).toBeVisible();
  });

  test('다음 승급일: "몰라도" 묻고 비우면 필수 오류 대신 어림으로 채우는 길을 알린다', async ({
    page,
  }) => {
    await openApp(page, { time: TIME });
    await talkToStep(page);
    await next(page).click();
    await expect(bubble(page)).toContainText('다음 승급일은 언제예요? 모르면 같이 어림해 채워요.');
    await expect(bubble(page)).not.toContainText('몰라도 괜찮아요');
    await next(page).click();
    await expect(page.locator('#welcome-talk')).toContainText(
      "비워 둘 수는 없어요. 모르면 아래 '잘 모르겠어요'를 눌러 어림한 날로 채워 주세요.",
    );
    await page.locator('#tk-guess').click();
    await next(page).click();
    await expect(bubble(page)).toContainText('월급날은 며칠이에요?');
  });

  test('확인 화면: [고치기]로 다녀오면 포커스가 고친 줄의 [고치기]에 돌아오고 새 값을 설명으로 읽는다', async ({
    page,
  }) => {
    await openApp(page, { time: TIME });
    await talkToStep(page);
    await next(page).click();
    await page.locator('#tk-guess').click();
    await next(page).click();
    await expect(bubble(page)).toContainText('월급날은 며칠이에요?');
    await next(page).click();
    await expect(
      page.getByRole('heading', { level: 1, name: '이대로 깨워 볼까요?' }),
    ).toBeVisible();
    await page.getByRole('button', { name: '생년월일 고치기' }).click();
    await fillDate(page, '생년월일', '2000-06-06');
    await page.getByRole('button', { name: /확인으로/ }).click();
    const edit = page.getByRole('button', { name: '생년월일 고치기' });
    await expect(edit).toBeFocused();
    await expect(edit).toHaveAccessibleDescription(/2000\. 6\. 6\./);
  });
});

test.describe('홈·지갑·연가 화면의 숫자와 말(#45)', () => {
  test('재직기간: 홈과 연가 화면이 같은 셈(군 복무를 넣은 연가 쪽은 꼭 그 기간만큼 길다)', async ({
    page,
  }) => {
    const seed = makeSeedV7(
      {
        hireDate: '2026-03-02',
        rankDate: '2026-03-02',
        birthDate: '2000-05-05',
        step: 3,
        nextStepDate: '2027-07-01',
      },
      { priorService: { kind: 'enlisted', months: 21, days: 0 } },
    );
    await openApp(page, { seed, time: TIME });
    // 2026-03-02 ~ 11-26(오늘 전날까지) = 8개월 25일. 예전에는 오늘까지 넣은 '째'의 기간(26일)이었다
    await expect(page.locator('#career')).toContainText('(8개월 25일)');
    await go(page, '연가');
    // 군 복무 1년 9개월을 더한 같은 셈
    await expect(page.locator('#main')).toContainText(
      '재직기간 2년 5개월 25일(임용 전 군 복무 포함)',
    );
  });

  test('오늘 창과 지갑은 이번 달·올해 번 봉급의 기준을 밝히고, 명절휴가비 날짜는 명절 당일이라고 쓰며, 봉급표 시행 시기를 단정하지 않는다', async ({
    page,
  }) => {
    await openApp(page, { seed: makeSeedV7(), time: TIME });
    await expect(page.locator('#main')).toContainText('이번 달(근무시간 기준)');
    const wallet = page.locator('#wallet');
    await expect(wallet).toContainText('그 달 날수로 나눠 날마다 쌓은 값이라');
    await expect(wallet).not.toContainText('해마다 1월');
    await expect(wallet).toContainText('개정되면 확정된 금액을 반영');
    // 2027년 설날(2월 7일)은 지급일이 아니라 지급 기준일(명절 당일)
    await expect(wallet).toContainText('설날 2월 7일');
  });

  test('국가직: 연말 저축을 넣은 직후 12월 날짜를 고르면 "2027년 1월 1일부터"라고 말한다', async ({
    page,
  }) => {
    await openApp(page, { seed: makeSeedV7(), hash: 'leave' });
    await page.locator('#leave-comp').getByRole('button', { name: '연말 정리' }).click();
    const dialog = page.getByRole('dialog');
    const save = dialog.getByRole('textbox', { name: '저축', exact: true });
    await save.fill('2');
    await save.blur();
    await dialog.getByRole('button', { name: '저축 2일을 통장에 넣기' }).click();
    await expect(dialog).toBeHidden();
    const calendar = page.locator('#leave-calendar');
    await calendar.getByRole('button', { name: '다음 달' }).click();
    await calendar.getByRole('gridcell', { name: /12월 29일/ }).click();
    await expect(page.locator('#leave-pool-hint')).toHaveText(
      '이날 쓸 수 있는 저축연가가 없어요. 넣은 저축연가는 2027년 1월 1일부터 쓸 수 있어요.',
    );
  });

  test('연가 달력: 날짜에서 Enter 를 누르면 "고른 날" 줄로 가고, 다음 Tab 이 기록 단추 쪽이다', async ({
    page,
  }) => {
    await openApp(page, { seed: makeSeedV7(), hash: 'leave' });
    const calendar = page.locator('#leave-calendar');
    await expect(calendar.getByRole('grid')).toHaveAccessibleDescription(/Enter 를 누르면/);
    await calendar.getByRole('gridcell', { name: /11월 25일/ }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(calendar.getByRole('gridcell', { name: /11월 26일/ })).toBeFocused();
    await page.keyboard.press('Enter');
    const picked = page.locator('#leave-picked');
    await expect(picked).toBeFocused();
    await expect(picked).toContainText('11월 26일');
    await expect(picked).toContainText('예정');
    // 기록하기 창 안에서 이어진다(달력이 아니라)
    await page.keyboard.press('Tab');
    const inEntry = await page.evaluate(
      () => document.activeElement?.closest('#leave-entry') !== null,
    );
    expect(inEntry).toBe(true);
  });
});

test.describe('직렬 찾기(#45)', () => {
  async function openEditor(page: Page) {
    await openApp(page, { seed: makeSeedV7(), hash: 'settings' });
    await tick(page, 3000);
    for (let i = 0; i < 3 && (await page.getByRole('dialog').count()) > 0; i += 1) {
      await page.getByRole('dialog').getByRole('button').last().click();
      await tick(page);
    }
    await page.locator('#set-profile').getByRole('button', { name: '고치기' }).click();
    return page.getByRole('dialog', { name: '내 정보 고치기' });
  }

  test('하나만 찾으면 [○○ 고르기] 단추로 한 번에 고르고(저절로 고르지 않음), 지방 일반직 + 교육행정을 고르면 국가 안내가 걷힌다', async ({
    page,
  }) => {
    const dialog = await openEditor(page);
    await dialog.getByRole('radio', { name: '지방 일반직 (일부 준비 중)', exact: true }).click();
    const find = dialog.getByRole('searchbox', { name: '직렬·직류 찾기' });
    await find.fill('교육행정');
    await expect(dialog.locator('#pf-series-found')).toHaveText(
      '1개 찾았어요. 아래 목록에서 골라 주세요. 국가공무원 직렬표에도 1개 있어요.',
    );
    const select = dialog.getByLabel('직렬', { exact: true });
    // 저절로 고르지 않는다
    await expect(select).toHaveValue('');
    await expect(dialog.locator('#pf-series-other')).toContainText(
      '국가공무원이면 직종에서 일반직을 골라 주세요.',
    );
    await dialog.getByRole('button', { name: '교육행정 고르기' }).click();
    await expect(select).toHaveValue('교육행정');
    await expect(select).toBeFocused();
    await expect(dialog.locator('#pf-series-found')).toHaveText('교육행정을 골랐어요.');
    await expect(dialog.locator('#pf-series-pick')).toHaveCount(0);
    // 맞게 골랐으니 '국가공무원이면 …' 안내는 거둔다
    await expect(dialog.locator('#pf-series-table')).toHaveCount(0);
    await expect(dialog).not.toContainText('국가공무원이면 직종에서');
  });

  test('짐작(이름에 든 조각)으로 하나만 찾으면 단추를 내지 않는다(Enter 와 같은 규칙)', async ({
    page,
  }) => {
    const dialog = await openEditor(page);
    const find = dialog.getByRole('searchbox', { name: '직렬·직류 찾기' });
    await find.fill('경찰행정');
    await expect(dialog.locator('#pf-series-found')).toContainText('직렬표에 없는 이름이에요');
    await expect(dialog.locator('#pf-series-pick')).toHaveCount(0);
  });
});

test.describe('확대 200%(높이가 낮은 화면, #45)', () => {
  test.use({ viewport: { width: 640, height: 360 } });

  test('머리띠는 본문과 함께 올라가고, 아래 탭은 낮아져 둘이 화면의 1/3 을 차지하지 않는다', async ({
    page,
  }) => {
    await openApp(page, { seed: makeSeedV7() });
    const top = page.locator('header.top');
    const tabs = page.getByRole('navigation', { name: '화면 이동' });
    const topBox = await top.boundingBox();
    const tabsBox = await tabs.boundingBox();
    if (!topBox || !tabsBox) throw new Error('머리띠·탭을 찾지 못했다');
    expect(tabsBox.height).toBeLessThanOrEqual(48);
    expect(topBox.height + tabsBox.height).toBeLessThan(360 / 3);
    await page.evaluate(() => window.scrollBy(0, 400));
    await expect
      .poll(async () => ((await top.boundingBox())?.y ?? 0) + topBox.height)
      .toBeLessThanOrEqual(0);
    // 탭 이름은 그대로 보인다
    await expect(tabs.getByRole('link', { name: '연가' })).toBeVisible();
  });
});
