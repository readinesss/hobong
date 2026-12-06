import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { makeSeed, openApp, storedData, tick } from './helpers.ts';

/** PNG 머리에서 가로·세로를 읽는다 */
function pngSize(buffer: Buffer): { width: number; height: number } {
  expect(buffer.subarray(1, 4).toString('ascii')).toBe('PNG');
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

async function savePng(page: Page): Promise<{ name: string; buffer: Buffer }> {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'PNG로 저장' }).click(),
  ]);
  return { name: file.suggestedFilename(), buffer: readFileSync(await file.path()) };
}

test.describe('캐릭터 카드', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page, { seed: makeSeed(), hash: 'card' });
    await tick(page, 2000);
  });

  test('정사각형·세로형 PNG로 저장된다', async ({ page }) => {
    const square = await savePng(page);
    expect(square.name).toBe('hobong-card-20261125.png');
    expect(pngSize(square.buffer)).toEqual({ width: 1080, height: 1080 });
    expect(square.buffer.length).toBeGreaterThan(5_000);

    await page.getByRole('radio', { name: '세로형' }).click();
    const portrait = await savePng(page);
    expect(pngSize(portrait.buffer)).toEqual({ width: 1080, height: 1620 });
    // 첫 카드를 만들면 배지를 받는다
    expect((await storedData(page))?.achievements['evt-card']).toEqual({ at: '2026-11-25' });
  });

  test('금액·정년은 기본으로 꺼져 있고 켠 것만 들어간다', async ({ page }) => {
    await expect(page.getByLabel(/월 봉급/)).not.toBeChecked();
    await expect(page.getByLabel(/정년 D-day/)).not.toBeChecked();
    await expect(page.getByLabel('배지')).toBeChecked();
    // 기본 설정에서는 '넣지 못했다'는 경고 대신 정사각형의 생김새만 사실대로 설명한다
    await expect(page.locator('#card-omitted')).toHaveCount(0);
    await expect(page.locator('#card-badge-note')).toContainText(
      '정사각형에는 켠 항목이 있으면 배지 줄이 들어가지 않아요',
    );
    // 켠 항목을 모두 끄면 정사각형에도 배지 줄이 들어간다(안내가 사라진다)
    await page.getByLabel(/재직기간/).uncheck();
    await expect(page.locator('#card-badge-note')).toHaveCount(0);
    await page.getByLabel(/재직기간/).check();
    const text = page.locator('#card-text pre');
    await expect(text).toContainText('9급 5호봉');
    await expect(text).not.toContainText('원');
    await expect(text).not.toContainText('정년');

    await page.getByLabel(/정년 D-day/).check();
    await expect(text).toContainText('정년 D-');
    // 글자 카드에는 금액을 켜도 넣지 않는다
    await page.getByLabel(/월 봉급/).check();
    await expect(text).not.toContainText('2,226,100');
    // 이미지 카드에는 금액과 함께 '봉급표 기준' 꼬리표가 들어간다(받는 사람은 앱의 안내를 볼 수 없다)
    const preview = page.locator('#card-preview [role="img"]');
    await expect(page.getByText('봉급표 금액이 그대로 보여요(수당·공제 전)')).toBeVisible();
    // 정사각형에는 한 줄만 들어간다: 빠진 항목은 말없이 버리지 않고 알려 준다
    const omitted = page.locator('#card-omitted');
    await expect(omitted).toContainText('월 봉급');
    await expect(omitted).toContainText('세로형에는 더 들어가요');
    await expect(preview).not.toHaveAttribute('aria-label', /월 봉급/);
    // 세로형에는 다 들어가고, 꼬리표도 잘리지 않는다
    await page.getByRole('radio', { name: '세로형' }).click();
    await expect(preview).toHaveAttribute('aria-label', /월 봉급 2,226,100원\(봉급표 기준\)/);
    await expect(preview).toHaveAttribute('aria-label', /정년 D-/);
    expect((await storedData(page))?.settings.card).toMatchObject({
      showSalary: true,
      showRetirement: true,
    });
  });

  test('정사각형에도 월 봉급 한 줄은 꼬리표까지 들어간다', async ({ page }) => {
    await page.getByLabel(/재직기간/).uncheck();
    await page.getByLabel(/월 봉급/).check();
    const preview = page.locator('#card-preview [role="img"]');
    await expect(preview).toHaveAttribute('aria-label', /월 봉급 2,226,100원\(봉급표 기준\)/);
    await expect(page.locator('#card-omitted')).toHaveCount(0);
  });

  test('금액 가리기가 켜져 있으면 미리보기에서 금액을 가리고, 내보낼 때 한 번 묻는다', async ({
    page,
  }) => {
    const tabs = page.getByRole('navigation', { name: '화면 이동' });
    await tabs.getByRole('link', { name: '설정' }).click();
    await page.getByLabel(/금액 보기/).uncheck();
    await tabs.getByRole('link', { name: '카드' }).click();
    await page.getByLabel(/재직기간/).uncheck();
    await page.getByLabel(/월 봉급/).check();
    const preview = page.locator('#card-preview [role="img"]');
    await expect(preview).toHaveAttribute('aria-label', /월 봉급 금액 가림/);
    await expect(preview).not.toHaveAttribute('aria-label', /2,226,100/);
    await expect(page.locator('#card-amount-masked')).toBeVisible();
    await page.getByRole('button', { name: 'PNG로 저장' }).click();
    const dialog = page.getByRole('dialog', { name: '금액을 넣을까요?' });
    await expect(dialog).toContainText('2,226,100원');
    await dialog.getByRole('button', { name: '취소' }).click();
    await expect(dialog).toHaveCount(0);
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      (async () => {
        await page.getByRole('button', { name: 'PNG로 저장' }).click();
        await page.getByRole('button', { name: '금액 넣어 내보내기' }).click();
      })(),
    ]);
    expect(file.suggestedFilename()).toMatch(/\.png$/);
  });

  test('글자 카드에 진행 막대와 서비스 주소가 들어간다', async ({ page }) => {
    const text = await page.locator('#card-text pre').innerText();
    expect(text).toContain('[호봉] 김주무관');
    expect(text).toMatch(/다음 승급 [■□]{10} \d+% \(D-37\)/);
    expect(text).toContain('readinesss.github.io/hobong');
    // 재직기간은 연·월까지만(일수까지 적으면 카드 날짜로 임용일이 역산된다)
    expect(text).toMatch(/재직 \d+년( \d+개월)?/);
    expect(text).not.toContain('일째');
  });

  test('이미지 복사가 안 되는 환경에서는 버튼을 숨기고 저장만 제공한다', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'ClipboardItem', { value: undefined, configurable: true });
    });
    await page.reload();
    await page.goto(page.url().split('#')[0] + '#card');
    await tick(page, 2000);
    await expect(page.getByRole('button', { name: '이미지 복사' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'PNG로 저장' })).toBeVisible();
    await expect(page.getByText('이미지 복사를 쓸 수 없어 저장만 제공해요')).toBeVisible();
  });

  test('저장이 막히면 이미지로 열어 길게 눌러 저장할 수 있다', async ({ page }) => {
    await page.getByRole('button', { name: /이미지로 열기/ }).click();
    const image = page.getByRole('dialog').getByRole('img', { name: '호봉이 카드' });
    await expect(image).toBeVisible();
    const src = await image.getAttribute('src');
    expect(src).toMatch(/^blob:/);
  });
});
