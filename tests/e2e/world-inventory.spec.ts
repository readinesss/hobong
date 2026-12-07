import { expect, test } from '@playwright/test';
import { fixture, openApp, storedData } from './helpers.ts';

test('world inventory equipment follows the companion home and survives reload', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'home' });
  const saved = (await storedData(page))?.character.look;
  const pet = page.locator('#status .pet canvas').first();
  await expect(pet).toBeVisible();
  const original = await pet.getAttribute('data-deco-pin');
  await page.getByRole('button', { name: '호봉월드 입장' }).click();
  const dialog = page.getByRole('dialog', { name: '호봉월드 · 첫 번째 강변' });
  await dialog.getByRole('button', { name: '메뉴 ☰', exact: true }).click();
  await dialog.getByRole('button', { name: '2D 지도 보기' }).click();
  await dialog.getByRole('button', { name: '둥지로 돌아가기' }).click();
  await dialog.getByRole('button', { name: /가방 0/ }).click();
  await expect(dialog.getByLabel('월드 메뉴')).toBeHidden();
  await expect(dialog.getByLabel('가방 패널')).toBeVisible();
  const bag = dialog.getByRole('region', { name: '탐험과 인벤토리' });
  await bag.getByRole('button', { name: /채집 · 둥지 리본핀/ }).click();
  await bag.getByRole('button', { name: '장착하기 · 둥지 리본핀' }).click();
  await expect(bag.getByRole('button', { name: '장착 해제 · 둥지 리본핀' })).toBeVisible();
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();
  await expect(pet).toHaveAttribute('data-deco-pin', 'ribbon');
  await page.reload();
  await expect(pet).toHaveAttribute('data-deco-pin', 'ribbon');
  expect((await storedData(page))?.character.look).toEqual(saved);
  await page.getByRole('button', { name: '호봉월드 입장' }).click();
  await dialog.getByRole('button', { name: /가방 1/ }).click();
  await bag.getByRole('button', { name: '장착 해제 · 둥지 리본핀' }).click();
  await expect(bag.getByRole('button', { name: '장착하기 · 둥지 리본핀' })).toBeVisible();
  await dialog.getByRole('button', { name: '닫기', exact: true }).click();
  await expect(pet).toHaveAttribute('data-deco-pin', original!);
  expect((await storedData(page))?.character.look).toEqual(saved);
});

test('a three-step spirit hunt gives one reward and permits retry without loss', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, { seed: fixture('backup-v7.json'), hash: 'world' });
  await page.getByRole('button', { name: '메뉴 ☰', exact: true }).click();
  await page.getByRole('button', { name: '2D 지도 보기' }).click();
  const map = page.getByRole('button', { name: /^탐험 지도/ });
  for (let i = 0; i < 2; i += 1) await map.press('ArrowDown');
  for (let i = 0; i < 9; i += 1) await map.press('ArrowRight');
  for (let i = 0; i < 3; i += 1) await map.press('ArrowDown');
  await expect(map).toHaveAttribute('data-world-x', '10');
  await expect(map).toHaveAttribute('data-world-y', '6');
  await page.getByRole('button', { name: /가방 0/ }).click();
  const bag = page.getByRole('region', { name: '탐험과 인벤토리' });
  await bag.getByRole('button', { name: /사냥 · 별빛 별핀/ }).click();
  await bag.getByRole('button', { name: '빈 1번 칸' }).click();
  await expect(bag.getByText('빛 정령 사냥 · 0/3')).toBeVisible();
  for (const cell of [2, 6, 8]) {
    await bag.getByRole('button', { name: '빛 정령 ' + cell + '번 칸' }).click();
  }
  await expect(bag.getByText('1/8 수집')).toBeVisible();
  await expect(bag.getByRole('button', { name: '장착하기 · 별빛 별핀' })).toBeVisible();
  await expect(bag.getByRole('button', { name: /사냥 · 별빛 별핀/ })).toHaveCount(0);
});

const lifeRoles = ['공무직', '인턴'] as const;
for (const role of lifeRoles) {
  test(role + ' can collect and wear adventure gear without a civil profile', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page);
    await page.getByRole('button', { name: role + '으로 시작', exact: true }).click();
    const home = page.getByRole('main', { name: '호봉이와 나의 생활' });
    for (let i = 0; i < 2; i += 1) {
      await home.getByRole('button', { name: '다음·건너뛰기' }).click();
    }
    await home.getByRole('button', { name: '기록 확인 및 적용' }).click();
    const pet = home.locator('.pet-pose canvas').first();
    await expect(pet).toBeVisible();
    const original = await pet.getAttribute('data-deco-pin');
    const before = await page.evaluate(() => localStorage.getItem('hobong.life.v1'));
    await home.getByRole('button', { name: '호봉월드 입장' }).click();
    const world = page.getByRole('dialog', { name: '호봉월드 · 첫 번째 강변' });
    await world.getByRole('button', { name: '메뉴 ☰', exact: true }).click();
    await world.getByRole('button', { name: '2D 지도 보기' }).click();
    await world.getByRole('button', { name: '둥지로 돌아가기' }).click();
    await world.getByRole('button', { name: /가방 0/ }).click();
    const bag = world.getByRole('region', { name: '탐험과 인벤토리' });
    await bag.getByRole('button', { name: /채집 · 둥지 리본핀/ }).click();
    await bag.getByRole('button', { name: '장착하기 · 둥지 리본핀' }).click();
    await world.getByRole('button', { name: '닫기', exact: true }).click();
    await expect(pet).toHaveAttribute('data-deco-pin', 'ribbon');
    await page.reload();
    const resume = page.getByRole('button', { name: '나의 생활 기록 이어하기' });
    if (await resume.isVisible()) await resume.click();
    await expect(pet).toHaveAttribute('data-deco-pin', 'ribbon');
    await home.getByRole('button', { name: '호봉월드 입장' }).click();
    await world.getByRole('button', { name: /가방 1/ }).click();
    await bag.getByRole('button', { name: '장착 해제 · 둥지 리본핀' }).click();
    await world.getByRole('button', { name: '닫기', exact: true }).click();
    await expect(pet).toHaveAttribute('data-deco-pin', original!);
    expect(await storedData(page)).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem('hobong.life.v1'))).toBe(before);
  });
}
