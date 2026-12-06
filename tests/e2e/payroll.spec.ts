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
  await expect(dialog.getByLabel('모든 지급·공제 항목을 확인했어요.')).not.toBeChecked();
  await expect(dialog.getByText('실수령액 합산: 미확인')).toBeVisible();
  await dialog.getByLabel('모든 지급·공제 항목을 확인했어요.').check();
  await expect(dialog.getByText('실수령액 합산: 1,100,000원')).toBeVisible();
  await dialog.getByRole('button', { name: '명세 저장' }).click();
  const raw = await page.evaluate(() => localStorage.getItem('hobong.life.v1'));
  expect(JSON.parse(raw ?? '{}').payroll).toHaveLength(2);
  await dialog.getByText('월별 실제 명세 합계', { exact: true }).click();
  await dialog.getByLabel('지급월 선택').selectOption('2026-06');
  await expect(dialog.getByText('최신 실제 명세 1건 · 불완전 또는 불일치 0건')).toBeVisible();
  await expect(dialog.getByText('월 실수령 합계: 미확인')).toBeVisible();
  await dialog.getByLabel('각 명세가 서로 다른 지급분이며 중복 합산이 아님을 확인했어요.').check();
  await expect(dialog.getByText('월 실수령 합계: 1,100,000원')).toBeVisible();
  await dialog.getByText('월별 지급·공제 항목별 합계', { exact: true }).click();
  await expect(dialog.getByText('지급 · 가상수당 (1행)', { exact: true })).toBeVisible();
  await expect(dialog.getByText('공제 · 가상공제 (1행)', { exact: true })).toBeVisible();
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
  await expect(tabs.getByRole('link', { name: '홈', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.reload();
  await expect(tabs.getByRole('link', { name: '연가', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('사용 안내는 선택형이며 건너뛰고 설정에서 다시 볼 수 있다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'settings' });
  await expect(page.getByRole('button', { name: '첫 사용 안내 시작' })).toHaveCount(0);
  await page.getByRole('button', { name: '사용 안내 다시 보기' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이 사용 안내' });
  await expect(dialog.getByText('안내 1/5')).toBeVisible();
  await dialog.getByRole('button', { name: '다음 안내' }).click();
  await expect(dialog.getByText('안내 2/5')).toBeVisible();
  await dialog.getByRole('button', { name: '안내 건너뛰기' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: '사용 안내 다시 보기' }).click();
  await expect(dialog.getByText('안내 1/5')).toBeVisible();
});

test('개발자 요청은 직접 작성한 내용만 메일 앱으로 전달한다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'settings' });
  await page.getByText('개발자에게 요청 작성', { exact: true }).click();
  await page.getByLabel('요청 종류', { exact: true }).selectOption('오류 신고');
  await page.getByLabel('요청 제목', { exact: true }).fill('가상 오류');
  await page.getByLabel('요청 내용', { exact: true }).fill('테스트 내용');
  const href = await page.getByRole('link', { name: '메일 앱에서 작성' }).getAttribute('href');
  expect(href).toBe(
    'mailto:hobongworld@gmail.com?subject=' +
      encodeURIComponent('[호봉이] [오류 신고] 가상 오류') +
      '&body=' +
      encodeURIComponent('테스트 내용'),
  );
});

test('명세 텍스트 파일을 기기 내부에서 읽고 확인된 상한만 표시한다', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  await page.getByRole('button', { name: '개인별 보수명세', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '개인별 보수명세' });
  await dialog.getByRole('button', { name: '금액 및 명세 입력 보기' }).click();
  await dialog.getByText('표 복사해서 붙여넣기', { exact: true }).click();
  await dialog.getByLabel('명세 텍스트 파일 선택').setInputFiles({
    name: 'synthetic.tsv',
    mimeType: 'text/tab-separated-values',
    buffer: Buffer.from('지급\t가상급여\t1500000\n공제\t가상공제\t100000'),
  });
  await expect(dialog.getByText('기기 안에서 읽었어요.', { exact: false })).toBeVisible();
  await expect(dialog.getByText('실수령액 합산: 미확인')).toBeVisible();
  await dialog.getByLabel('모든 지급·공제 항목을 확인했어요.').check();
  await expect(dialog.getByText('실수령액 합산: 1,400,000원')).toBeVisible();
  await dialog.getByLabel('명세서 실수령액 (선택)').fill('1400000');
  await expect(dialog.getByLabel('모든 지급·공제 항목을 확인했어요.')).not.toBeChecked();
  await dialog.getByLabel('모든 지급·공제 항목을 확인했어요.').check();
  await dialog.getByLabel('명세 이름', { exact: true }).fill('가상 명세');
  await expect(dialog.getByLabel('모든 지급·공제 항목을 확인했어요.')).not.toBeChecked();
  await dialog.getByText('기술정보수당 상한 참고', { exact: true }).click();
  await dialog.getByLabel('일반직 계급 (숫자)').fill('9');
  await dialog.getByLabel('기관이 확인한 가산 대상 자격 종류').selectOption('engineer');
  await expect(dialog.getByText('자격 가산금 월 상한: 미확인')).toBeVisible();
  await dialog.getByLabel('기관 확인 지급 대상').selectOption('yes');
  await expect(dialog.getByText('자격 가산금 월 상한: 30,000원')).toBeVisible();
  await expect(dialog.getByText('기술정보수당 월 상한: 20,000원')).toBeVisible();
  await dialog.getByText('연금·건강보험 산식 참고', { exact: true }).click();
  await dialog.getByLabel('공무원연금 가입자의 확인된 기준소득월액 (원)').fill('2000000');
  await dialog.getByLabel('건강보험 직장가입자의 확인된 보수월액 (원)').fill('3000000');
  await expect(dialog.getByText('일반기여금 (9%): 180,000원')).toBeVisible();
  await expect(dialog.getByText('건강보험 본인부담 (3.595%): 107,850원')).toBeVisible();
  expect(errors).toEqual([]);
});

test('늦게 읽힌 명세 파일이 새 파일의 초안을 덮지 않는다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  await page.getByRole('button', { name: '개인별 보수명세', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '개인별 보수명세' });
  await dialog.getByRole('button', { name: '금액 및 명세 입력 보기' }).click();
  await dialog.getByText('표 복사해서 붙여넣기', { exact: true }).click();
  await page.evaluate(() => {
    const original = File.prototype.text;
    File.prototype.text = function () {
      if (this.name !== 'slow.tsv') return original.call(this);
      return new Promise<string>((resolve) => {
        Reflect.set(window, '__finishSlowPayFile', resolve);
      });
    };
  });
  const input = dialog.getByLabel('명세 텍스트 파일 선택');
  await input.setInputFiles({
    name: 'slow.tsv',
    mimeType: 'text/tab-separated-values',
    buffer: Buffer.from('old'),
  });
  await expect
    .poll(() => page.evaluate(() => typeof Reflect.get(window, '__finishSlowPayFile')))
    .toBe('function');
  await input.setInputFiles({
    name: 'new.tsv',
    mimeType: 'text/tab-separated-values',
    buffer: Buffer.from('지급\t새명세\t1200000'),
  });
  await expect(dialog.getByLabel('항목명', { exact: true })).toHaveValue('새명세');
  await page.evaluate(async () => {
    Reflect.get(window, '__finishSlowPayFile')('지급\t옛명세\t1000000');
    await Promise.resolve();
  });
  await expect(dialog.getByLabel('항목명', { exact: true })).toHaveCount(1);
  await expect(dialog.getByLabel('항목명', { exact: true })).toHaveValue('새명세');
});

test('공백만 다른 명세 이름으로 기존 지급분을 중복 작성하지 않는다', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  await page.getByRole('button', { name: '개인별 보수명세', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '개인별 보수명세' });
  await dialog.getByRole('button', { name: '금액 및 명세 입력 보기' }).click();
  await dialog.getByLabel('명세 이름', { exact: true }).fill('  정기급여  ');
  await dialog.getByRole('button', { name: '지급 항목 추가' }).click();
  await dialog.getByLabel('항목명', { exact: true }).fill('기본급');
  await dialog.getByLabel('금액 (원)', { exact: true }).fill('1000000');
  await dialog.getByRole('button', { name: '명세 저장' }).click();
  await expect(dialog.getByText('명세를 저장했어요.', { exact: true })).toBeVisible();
  await dialog.getByLabel('명세 이름', { exact: true }).fill('정기급여');
  await dialog.getByLabel('금액 (원)', { exact: true }).fill('1100000');
  await dialog.getByRole('button', { name: '명세 저장' }).click();
  await expect(dialog.getByText('명세를 저장했어요.', { exact: true })).toBeVisible();
  const records = await page.evaluate(
    () => JSON.parse(localStorage.getItem('hobong.life.v1') ?? '{}').payroll,
  );
  expect(records).toHaveLength(2);
  expect(records.map((item: { label: string }) => item.label)).toEqual(['정기급여', '정기급여']);
});
