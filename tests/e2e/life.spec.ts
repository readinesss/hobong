import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { collectErrors, fixture, openApp, storedData } from './helpers.ts';

test('인사정보 없이 생활 성장, 직종 전환과 교감 보존', async ({ page }) => {
  const errors = collectErrors(page);
  await openApp(page);
  await page.getByRole('button', { name: '공통 생활 모드 열기' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이와 나의 생활' });
  await dialog.getByRole('button', { name: '교감', exact: true }).click();
  await expect(dialog.getByText('생활의 깃 · 1일')).toBeVisible();
  await dialog.getByRole('button', { name: '근무조건 설정' }).click();
  await dialog.getByLabel('직업', { exact: true }).selectOption('intern');
  await dialog.getByRole('button', { name: '다음·건너뛰기' }).click();
  await dialog.getByRole('button', { name: '다음·건너뛰기' }).click();
  await dialog.getByRole('button', { name: '기록 확인 및 적용' }).click();
  await expect(dialog.getByText('인턴 · 호칭 미정')).toBeVisible();
  await dialog.getByRole('button', { name: '새로운 일터' }).click();
  await dialog.getByLabel('직업', { exact: true }).selectOption('civil');
  await dialog.getByLabel('입직 경로').selectOption('policeGeneral');
  await dialog.getByRole('button', { name: '다음·건너뛰기' }).click();
  await dialog.getByRole('button', { name: '다음·건너뛰기' }).click();
  await dialog.getByRole('button', { name: '기록 확인 및 적용' }).click();
  await expect(dialog.getByText('일반직 경찰청 구분모집 (경찰행정직 행정관)')).toBeVisible();
  await expect(dialog.getByText('생활의 깃 · 1일')).toBeVisible();
  expect(await storedData(page)).toBeNull();
  await page.reload();
  await page.getByRole('button', { name: '공통 생활 모드 열기' }).click();
  await expect(dialog.getByText('생활의 깃 · 1일')).toBeVisible();
  expect(errors).toEqual([]);
});

test('직업을 등록하지 않고 남긴 첫 교감도 시작 화면에서 이어진다', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: '공통 생활 모드 열기' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이와 나의 생활' });
  await dialog.getByRole('button', { name: '교감', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: '나의 생활 기록 이어하기' }).click();
  await expect(dialog.getByText('생활의 깃 · 1일')).toBeVisible();
  expect(await storedData(page)).toBeNull();
});

test('기존 공무원 인사 프로필과 생활 성장 분리', async ({ page }) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  const before = (await storedData(page))?.profile;
  await page.getByRole('button', { name: '나의 생활 성장' }).click();
  await page
    .getByRole('dialog', { name: '호봉이와 나의 생활' })
    .getByRole('button', { name: '교감', exact: true })
    .click();
  expect((await storedData(page))?.profile).toEqual(before);
});

test('공통 생활 장식·추억·외형 파일을 실제로 생성한다', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: '공통 생활 모드 열기' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이와 나의 생활' });
  await dialog.getByRole('button', { name: '학습', exact: true }).click();
  await dialog.getByRole('button', { name: '놀이', exact: true }).click();
  await expect(dialog.getByText('생활의 깃 · 1일')).toBeVisible();
  await dialog.getByText('호봉이와 나의 인생 앨범', { exact: true }).click();
  await expect(dialog.getByText('우리의 첫 교감', { exact: false })).toBeVisible();
  await dialog.getByLabel('앨범 종류').selectOption('work');
  await expect(dialog.getByText('아직 남겨진 기록이 없어요.')).toBeVisible();
  await dialog.getByText('호봉이와 나의 인생 앨범', { exact: true }).click();
  await dialog.getByText('추억 장식과 생활 도감', { exact: true }).click();
  await dialog.getByRole('button', { name: '작은 화분' }).click();
  await expect(dialog.getByRole('button', { name: '작은 화분' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(dialog.getByRole('button', { name: '별빛 장식' })).toBeDisabled();
  await dialog.getByLabel('배치할 장식').selectOption('plant');
  await dialog.getByRole('button', { name: '오른쪽 · 이동' }).click();
  await expect(dialog.getByText('배치 위치: 16, 53')).toBeVisible();
  const raw = await page.evaluate(() => localStorage.getItem('hobong.life.v1'));
  expect(JSON.parse(raw ?? '{}').memories).toHaveLength(1);
  expect(JSON.parse(raw ?? '{}').memories[0].action).toBe('learn');
  expect(JSON.parse(raw ?? '{}').decorations).toEqual(['plant']);
  expect(JSON.parse(raw ?? '{}').placements.plant).toEqual({ x: 16, y: 53 });
  await dialog.getByText('생활 기록 백업·관리', { exact: true }).click();
  const downloading = page.waitForEvent('download');
  await dialog.getByRole('button', { name: '위젯용 외형 파일 내보내기' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('hobong-widget.json');
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const projection = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  expect(Object.keys(projection).sort()).toEqual(['format', 'height', 'rgba', 'version', 'width']);
  expect(Buffer.from(projection.rgba, 'base64')).toHaveLength(48 * 48 * 4);
});

test('연구 판본은 명시적으로 열고 실제 기록으로만 선택한다', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: '공통 생활 모드 열기' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이와 나의 생활' });
  await dialog.getByRole('button', { name: '근무조건 설정' }).click();
  await dialog.getByLabel('직업', { exact: true }).selectOption('civil');
  await dialog.getByLabel('분류 범위', { exact: true }).selectOption({ label: '군무원' });
  await dialog.getByText('직렬·직류 참고 목록 검색', { exact: true }).click();
  await dialog.getByLabel('직렬·직류 검색').fill('행정');
  await expect(dialog.getByText('검색 결과 0개 (최대 30개 표시)')).toBeVisible();
  await dialog.getByLabel('현행 효력 미확인 연구 판본도 보기').check();
  const result = dialog.getByRole('button', { name: /행정.*군무원.*현행 효력 미확인/ }).first();
  await expect(result).toBeVisible();
  await result.click();
  await expect(dialog.getByLabel('직렬·직류·담당 직무 (직접 기록)')).toHaveValue('행정');
  expect(await storedData(page)).toBeNull();
});

test('기관별 휴가 원장과 지급 기록을 실제로 보존한다', async ({ page }) => {
  await openApp(page, { time: '2026-12-04T10:30:00+09:00' });
  await page.getByRole('button', { name: '공통 생활 모드 열기' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이와 나의 생활' });
  await dialog.getByRole('button', { name: '근무조건 설정' }).click();
  await dialog.getByLabel('직업', { exact: true }).selectOption('worker');
  await dialog.getByRole('button', { name: '다음·건너뛰기' }).click();
  await dialog.getByRole('button', { name: '다음·건너뛰기' }).click();
  await dialog.getByLabel('확인한 휴가 잔액 (분)').fill('600');
  await dialog.getByLabel('휴가 잔액 확인일 (그날 종료 기준)').fill('2026-12-01');
  await dialog.getByRole('button', { name: '기록 확인 및 적용' }).click();
  await dialog.getByRole('button', { name: '근무조건 보기' }).click();
  await dialog.getByText('실제 급여·휴가 원장', { exact: true }).click();
  await dialog.getByLabel('기록 날짜 (비우면 오늘)').fill('2026-12-02');
  await dialog.getByLabel('휴가 시간 (분)').fill('120');
  await dialog.getByRole('button', { name: '실제 기록 추가' }).click();
  await expect(dialog.getByText('기록 반영 잔액: 480분')).toBeVisible();
  const raw = await page.evaluate(() => localStorage.getItem('hobong.life.v1'));
  expect(JSON.parse(raw ?? '{}').current.ledger[0].amount).toBe(120);
});

test('2026 공고에서 경찰청 전국 모집을 실제 경력 기록으로 선택한다', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: '공통 생활 모드 열기' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이와 나의 생활' });
  await dialog.getByRole('button', { name: '근무조건 설정' }).click();
  await dialog.getByLabel('직업', { exact: true }).selectOption('civil');
  await dialog.getByText('2026년 국가직 9급 채용 공고 참고', { exact: true }).click();
  await dialog.getByLabel('2026년 모집 검색').fill('경찰청');
  await dialog.getByRole('button', { name: '행정직(일반행정) · 경찰청 전국' }).click();
  await expect(dialog.getByLabel('입직 경로')).toHaveValue('policeGeneral');
});

test('인턴 초기 휴가와 계약 일정은 공직 프로필 없이 기록할 수 있다', async ({ page }) => {
  await openApp(page, { time: '2026-12-04T10:30:00+09:00' });
  await page.getByRole('button', { name: '공통 생활 모드 열기' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이와 나의 생활' });
  await dialog.getByRole('button', { name: '근무조건 설정' }).click();
  await dialog.getByLabel('직업', { exact: true }).selectOption('intern');
  await dialog.getByRole('button', { name: '다음·건너뛰기' }).click();
  await dialog.getByLabel('출근', { exact: true }).fill('09:00');
  await dialog.getByLabel('퇴근', { exact: true }).fill('16:00');
  await dialog.getByLabel('휴게시간 (분)').fill('60');
  await dialog.getByLabel('동일 일정의 주 근무일수 (선택)').fill('3');
  await dialog.getByRole('button', { name: '다음·건너뛰기' }).click();
  await dialog.getByLabel('초기 휴가 입력 방식').selectOption('initial');
  await dialog.getByLabel('하루 휴가 기준 (분)').fill('360');
  await dialog.getByLabel('총 부여 휴가 (일)').fill('4');
  await dialog.getByLabel('이미 사용한 휴가 (일)').fill('1');
  await dialog.getByLabel('추가 사용 시간 (분)').fill('60');
  await dialog.getByLabel('휴가 잔액 확인일 (그날 종료 기준)').fill('2026-12-01');
  await dialog.getByRole('button', { name: '기록 확인 및 적용' }).click();
  await dialog.getByRole('button', { name: '근무조건 보기' }).click();
  await dialog.getByText('실제 급여·휴가 원장', { exact: true }).click();
  await expect(dialog.getByText('기록 반영 잔액: 1020분')).toBeVisible();
  const raw = await page.evaluate(() => localStorage.getItem('hobong.life.v1'));
  expect(JSON.parse(raw ?? '{}').current.initialUsed).toBe(420);
  expect(await storedData(page)).toBeNull();
});

for (const [role, label] of [
  ['worker', '공무직'],
  ['intern', '인턴'],
] as const) {
  test(`${label} 직접 시작과 재방문은 공직 프로필을 요구하지 않는다`, async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: `${label}으로 시작` }).click();
    const dialog = page.getByRole('main', { name: '호봉이와 나의 생활' });
    await expect(dialog.getByRole('heading', { name: '호봉이와 나의 생활' })).toBeFocused();
    await expect(page.locator('#welcome-intro')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(dialog.getByLabel('직업', { exact: true })).toHaveValue(role);
    await expect(dialog.locator('#work-meeting-reply')).toContainText(/작은|함께/);
    await dialog.getByRole('button', { name: '다음·건너뛰기' }).click();
    await expect(dialog.locator('#work-meeting-reply')).toContainText(/가방|수첩/);
    await dialog.getByLabel('시작일', { exact: true }).fill('2026-11-01');
    await dialog.getByLabel('종료일', { exact: true }).fill('2026-12-31');
    await dialog.getByRole('button', { name: '다음·건너뛰기' }).click();
    await expect(dialog.locator('#work-meeting-reply')).toContainText('달력');
    await dialog.getByLabel('급여 단위').selectOption('hour');
    await dialog.getByLabel('실제 계약 급여 (원)').fill('12000');
    await dialog.getByLabel('급여일', { exact: true }).fill('25');
    await dialog.getByRole('button', { name: '기록 확인 및 적용' }).click();
    await expect(dialog.getByText(`${label} · 호칭 미정`)).toBeVisible();
    await expect(dialog.getByText('계약 종료 D-36', { exact: true })).toBeVisible();
    await expect(dialog.getByText('계약 진행률 40%', { exact: true })).toBeVisible();
    await expect(dialog.getByText('정기 급여일 D-day · 2026-11-25')).toBeVisible();
    await expect(
      dialog.getByText('달력에 월급날 표시가 있어요! 함께 작은 기쁨을 나눠요.'),
    ).toBeVisible();
    await page.reload();
    await expect(dialog.getByText(`${label} · 호칭 미정`)).toBeVisible();
    await expect(page.locator('#welcome-intro')).toHaveCount(0);
    for (const name of ['교감', '휴식', '학습', '놀이', '미니게임', '호봉월드 입장']) {
      await expect(dialog.getByRole('button', { name, exact: true })).toBeEnabled();
    }
    await dialog.getByRole('button', { name: '근무조건 보기' }).click();
    const hourly = dialog.locator('p').filter({ hasText: /^시급:/ });
    await hourly.getByRole('button', { name: '금액 가려짐, 클릭하면 금액 보기' }).click();
    await expect(hourly).toContainText('12,000원');
    // 근로기준법 참고 계산은 원문 대조 체계에 들어오기 전까지 준비 중이다(소유자 결정 D2,
    // labor-reference-status.ts). 계산기는 열리지 않고 금액도 보이지 않는다
    await expect(dialog.locator('#labor-reference-pending')).toContainText('준비 중');
    for (const name of [
      '연장·야간·휴일 가산임금 참고 계산',
      '주휴수당 참고 계산',
      '법정 연차 발생량 참고 계산',
      '퇴직금 참고 계산',
      '근로자 4대 보험·실수령 참고 계산',
    ])
      await expect(dialog.getByText(name, { exact: true })).toHaveCount(0);
    expect(await storedData(page)).toBeNull();
    await dialog.getByRole('button', { name: '시작 화면으로' }).click();
    await expect(page.getByRole('button', { name: '나의 생활 기록 이어하기' })).toBeFocused();
    await expect(page.locator('#welcome-intro')).toBeVisible();
    await expect(dialog).toHaveCount(0);
  });
}

test('추억 성격 연동은 선택 사항이며 직접 설정하면 해제된다', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    const days = ['2026-11-01', '2026-11-02', '2026-11-03'];
    localStorage.setItem(
      'hobong.life.v1',
      JSON.stringify({
        version: 1,
        current: null,
        history: [],
        days,
        room: 'office',
        decorations: [],
        placements: {},
        memories: days.map((day) => ({ day, action: 'learn' })),
        payroll: [],
      }),
    );
  });
  await page.reload();
  await page.getByRole('button', { name: '공통 생활 모드 열기' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이와 나의 생활' });
  await dialog.getByText('추억으로 자라는 성격', { exact: true }).click();
  await expect(dialog.getByText('현재 성격: 차분해요')).toBeVisible();
  await expect(dialog.getByText('함께한 추억에서 발견한 성향: 호기심이 많아요')).toBeVisible();
  const follow = dialog.getByLabel('추억에 맞춰 성격과 자율 행동 바꾸기');
  await follow.check();
  await expect(dialog.getByText('현재 성격: 호기심이 많아요')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '공통 생활 모드 열기' }).click();
  await dialog.getByText('추억으로 자라는 성격', { exact: true }).click();
  await expect(follow).toBeChecked();
  await dialog.getByRole('button', { name: '호봉이와 쉬어 가기' }).click();
  const nest = page.getByRole('dialog', { name: '호봉이의 둥지' });
  await nest.getByRole('button', { name: '활발해요', exact: true }).click();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('hobong.prefs') ?? '{}').nest),
  ).toMatchObject({ personality: 'lively', followMemory: false });
});

test('암호화 통합 이동 파일에서 동반자 기록을 추출해 기존 복구 기능으로 가져온다', async ({
  page,
}) => {
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  await page.getByRole('button', { name: '나의 생활 성장' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이와 나의 생활' });
  await dialog.getByRole('button', { name: '학습', exact: true }).click();
  const before = await page.evaluate(() => localStorage.getItem('hobong.life.v1'));
  const profile = (await storedData(page))?.profile;
  await dialog.getByText('생활 기록 백업·관리', { exact: true }).click();
  await dialog.getByText('통합 이동 파일 (시험 기능)', { exact: true }).click();
  const password = dialog.getByLabel('통합 파일 암호');
  await password.fill('hobong-transfer-test');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: '암호화 통합 파일 내려받기' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('hobong-transfer-v1-locked.json');
  const raw = readFileSync(await download.path(), 'utf8');
  expect(JSON.parse(raw).format).toBe('hobong-transfer-locked');
  expect(raw).not.toContain('schemaVersion');
  const input = dialog.getByLabel('통합 이동 파일 열기');
  const file = { name: 'transfer.json', mimeType: 'application/json', buffer: Buffer.from(raw) };
  await password.fill('wrong-password');
  await input.setInputFiles(file);
  await expect(dialog.getByText('암호가 틀렸거나 지원하지 않는 통합 파일이에요.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: '동반자 파일 꺼내기' })).toHaveCount(0);
  await password.fill('hobong-transfer-test');
  await input.setInputFiles(file);
  const extract = dialog.getByRole('button', { name: '동반자 파일 꺼내기' });
  await expect(extract).toBeVisible();
  const [section] = await Promise.all([page.waitForEvent('download'), extract.click()]);
  const companion = readFileSync(await section.path(), 'utf8');
  expect(JSON.parse(companion).life.memories).toEqual(JSON.parse(before ?? '{}').memories);
  await dialog.getByLabel('동반자 패키지 불러오기').setInputFiles({
    name: 'companion.json',
    mimeType: 'application/json',
    buffer: Buffer.from(companion),
  });
  await dialog.getByRole('button', { name: '동반자 기록 합치기' }).click();
  await expect(dialog.getByText('동반자 기록을 합쳤어요.')).toBeVisible();
  expect((await storedData(page))?.profile).toEqual(profile);
  const after = await page.evaluate(() => localStorage.getItem('hobong.life.v1'));
  expect(JSON.parse(after ?? '{}').memories).toEqual(JSON.parse(before ?? '{}').memories);
  const conflict = JSON.parse(companion);
  conflict.life.memories[0].action = 'play';
  await dialog.getByLabel('동반자 패키지 불러오기').setInputFiles({
    name: 'conflict.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(conflict)),
  });
  await dialog.getByRole('button', { name: '동반자 기록 합치기' }).click();
  await expect(dialog.getByText(/자동으로 합치지 않았어요/)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('hobong.life.v1'))).toBe(after);
});

test('생활 기록 복원 확인 중 다른 탭의 변경이 있으면 덮어쓰지 않는다', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: '공통 생활 모드 열기' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉이와 나의 생활' });
  await dialog.getByRole('button', { name: '학습', exact: true }).click();
  const raw = await page.evaluate(() => localStorage.getItem('hobong.life.v1'));
  const incoming = JSON.parse(raw ?? '{}');
  incoming.memories[0].action = 'play';
  await dialog.getByText('생활 기록 백업·관리', { exact: true }).click();
  await dialog.getByLabel('생활 기록 불러오기').setInputFiles({
    name: 'life.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(incoming)),
  });
  const confirm = dialog.getByRole('button', { name: '확인 후 불러오기' });
  await expect(confirm).toBeVisible();
  const changed = JSON.parse(raw ?? '{}');
  changed.memories[0].action = 'rest';
  const latest = JSON.stringify(changed);
  await page.evaluate((value) => localStorage.setItem('hobong.life.v1', value), latest);
  await confirm.click();
  await expect(
    dialog.getByText('확인하는 사이 생활 기록이 바뀌었어요. 파일을 다시 골라 주세요.'),
  ).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('hobong.life.v1'))).toBe(latest);
});
