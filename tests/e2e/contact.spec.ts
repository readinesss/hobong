import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { allowClipboard, collectErrors, makeSeed, openApp, ROOT, tick } from './helpers.ts';

/**
 * 제안·문의와 호봉이의 꿈(#28). 메일 주소는 data/site.json 에서 읽는다.
 * 주소가 비어 있으면 '준비 중'만 보이고, 메일 쓰기 링크(mailto)는 화면에 없다.
 */
const site = JSON.parse(readFileSync(join(ROOT, 'data', 'site.json'), 'utf8')) as {
  contactEmail: string;
  dreams: { id: string; status: string; title: string }[];
};
const hasEmail = site.contactEmail.trim() !== '';

test.describe('제안·문의와 호봉이의 꿈', () => {
  test('설정 화면에 두 창이 있고, 주소가 없으면 준비 중이라고만 한다', async ({ page }) => {
    const errors = collectErrors(page);
    await openApp(page, { seed: makeSeed(), hash: 'settings' });
    const contact = page.locator('#set-contact');
    await expect(contact.getByRole('heading', { name: '제안·문의' })).toBeVisible();
    await expect(contact).toContainText('공식 서비스가 아니에요');
    await expect(contact).toContainText('개인정보는 적지 않아도 돼요');
    if (hasEmail) {
      await expect(contact.getByRole('link', { name: '메일 쓰기' })).toHaveAttribute(
        'href',
        new RegExp(`^mailto:${site.contactEmail.trim().replace(/[.+]/g, '\\$&')}\\?subject=`),
      );
    } else {
      await expect(page.locator('#contact-pending')).toContainText('메일 주소를 준비하고 있어요');
      await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
      await expect(contact.getByRole('button', { name: '주소 복사' })).toHaveCount(0);
    }
    // 앱 정보: 버전과 규정 데이터 연도만(입력한 닉네임 같은 개인 정보는 없다)
    await expect(contact).toContainText(/호봉 \d+\.\d+\.\d+ · 규정 데이터 \d{4}년/);
    await expect(contact).not.toContainText('김주무관');
    expect(errors).toEqual([]);
  });

  test('앱 정보 복사를 누르면 알려 준다', async ({ page, browserName }) => {
    await openApp(page, { seed: makeSeed(), hash: 'settings' });
    await allowClipboard(page, browserName);
    await page.locator('#set-contact').getByRole('button', { name: '앱 정보 복사' }).click();
    await tick(page);
    await expect(page.getByText('앱 정보를 복사했어요.')).toBeVisible();
  });

  test('호봉이의 꿈은 상태별로 묶어 모두 보여 준다', async ({ page }) => {
    await openApp(page, { seed: makeSeed(), hash: 'settings' });
    const dreams = page.locator('#set-dreams');
    await expect(dreams.getByRole('heading', { name: '호봉이의 꿈' })).toBeVisible();
    const labels: Record<string, string> = {
      done: '이룬 꿈',
      growing: '자라는 중',
      dream: '꾸는 꿈',
    };
    for (const [status, label] of Object.entries(labels)) {
      const count = site.dreams.filter((d) => d.status === status).length;
      if (count === 0) continue;
      const group = dreams.getByRole('region', { name: new RegExp(`^${label}`) });
      await expect(group.getByRole('listitem')).toHaveCount(count);
    }
    for (const dream of site.dreams) await expect(dreams).toContainText(dream.title);
  });
});

test('문의는 시작 화면에서도 열리고 로컬 이미지 첨부·삭제가 가능하다', async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole('button', { name: '개발자에게 문의', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '개발자에게 문의' });
  await expect(dialog.getByText('현재 화면 보내기 (선택)')).toBeVisible();
  await dialog.getByLabel('캡처 이미지 파일 선택').setInputFiles({
    name: 'sample.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWQAAAABJRU5ErkJggg==',
      'base64',
    ),
  });
  await expect(dialog.getByRole('img', { name: '첨부 예정 화면 미리보기' })).toBeVisible();
  const download = dialog.getByRole('button', { name: '이미지 내려받기' });
  const copy = dialog.getByRole('button', { name: '이미지 복사' });
  const reviewed = dialog.getByRole('checkbox', { name: /민감정보가 없는지 확인/ });
  await expect(download).toBeDisabled();
  await expect(copy).toBeDisabled();
  await reviewed.check();
  await expect(download).toBeEnabled();
  await expect(copy).toBeEnabled();
  await reviewed.uncheck();
  await expect(download).toBeDisabled();
  await expect(copy).toBeDisabled();
  await dialog.getByRole('button', { name: '첨부 제거' }).click();
  await expect(dialog.getByRole('img', { name: '첨부 예정 화면 미리보기' })).toHaveCount(0);
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();
  await expect(page.getByRole('button', { name: '개발자에게 문의', exact: true })).toBeVisible();
});

test('문의 버튼은 데스크톱에서 본문을 덮지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openApp(page, { seed: makeSeed(), hash: 'leave' });
  const launcher = page.getByRole('button', { name: '개발자에게 문의', exact: true });
  await expect(launcher).toBeVisible();
  expect(await launcher.evaluate((el) => getComputedStyle(el).position)).not.toBe('fixed');
  await launcher.click();
  await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).click();
  await expect(launcher).toBeFocused();
});
