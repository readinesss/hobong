import { expect, test, type Locator, type Page } from '@playwright/test';
import { closeDialogs, collectErrors, makeSeedV7, openApp, tick } from './helpers.ts';

/**
 * 쉬어 가기 미니게임 '호봉이 결재 받기'(#55): 열기·키로 놀기·멈춤(Esc·탭 가림)·끝 화면·다시 하기·닫기와 포커스,
 * 최고 점수(저장소가 막혀도), 휴대폰 터치 단추·끌기.
 * 시계는 openApp 이 고정한다(page.clock). 놀이 시간은 tick(runFor)으로만 흘린다 — 실제 시간·엔진 속도에 기대지 않는다.
 * 점수 값은 단언하지 않는다(엔진마다 삼각함수 끝자리가 달라 구름 자리가 미세하게 다를 수 있다).
 */
function seed(reduced = true): string {
  const env = JSON.parse(makeSeedV7({ rank: '7', step: 8 })) as {
    data: { settings: { reduceMotion: boolean } };
  };
  env.data.settings.reduceMotion = reduced;
  return JSON.stringify(env);
}

async function openGame(page: Page, reduced = true): Promise<Locator> {
  await openApp(page, { seed: seed(reduced) });
  await closeDialogs(page);
  await freezeClock(page);
  await page.locator('#status-game').click();
  const dialog = page.getByRole('dialog', { name: '호봉이 결재 받기' });
  await expect(dialog).toBeVisible();
  await tick(page, 200);
  return dialog;
}

async function freezeClock(page: Page): Promise<void> {
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(new Date(now + 1000));
}

/** 긴 가상 시간은 작은 묶음으로 진행하고, 끝난 뒤 남은 프레임을 불필요하게 돌리지 않는다. */
async function playToEnd(page: Page, budget: number): Promise<void> {
  const start = Date.now();
  let elapsed = 0;
  while (elapsed < budget) {
    const step = Math.min(1000, budget - elapsed);
    await tick(page, step);
    elapsed += step;
    const phase = await stage(page).getAttribute('data-phase');
    if (phase === 'over') break;
    expect(phase).toBe('play');
  }
  console.log('game end probe', elapsed, 'virtual ms;', Date.now() - start, 'real ms');
  await expect(stage(page)).toHaveAttribute('data-phase', 'over');
}

const stage = (page: Page) => page.locator('.game .stage');
const say = (page: Page) => page.locator('#game-say');
const secs = async (page: Page) =>
  Number((await page.locator('#game-time').textContent())?.replace(/\D/g, ''));

test.describe('쉬어 가기 미니게임', () => {
  test('키보드로 시작·이동·멈춤·이어 하기·끝·다시 하기, Esc 두 번에 닫히고 포커스가 돌아온다', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = collectErrors(page);
    const requests: string[] = [];
    page.on('request', (r) => {
      if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) requests.push(r.url());
    });
    const dialog = await openGame(page);
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    // 처음 포커스는 [시작하기]
    await expect(page.locator('#game-start')).toBeFocused();
    await expect(dialog.locator('#game-intro')).toContainText('야근 구름');
    await expect(stage(page)).toHaveAttribute('data-phase', 'ready');

    // Tab 은 창 밖으로 나가지 않는다
    for (let i = 0; i < 4; i += 1) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    await page.locator('#game-start').focus();

    await page.keyboard.press('Enter');
    await tick(page, 50);
    await expect(stage(page)).toHaveAttribute('data-phase', 'play');
    await expect(say(page)).toContainText('시작!');
    await expect(stage(page)).toBeFocused();
    await expect(page.locator('#game-time')).toContainText('45초');

    // ← 를 누르고 있으면 왼쪽 끝까지 간다(→ 는 오른쪽)
    const x0 = Number(await stage(page).getAttribute('data-x'));
    await page.keyboard.down('ArrowLeft');
    await tick(page, 400);
    await page.keyboard.up('ArrowLeft');
    const x1 = Number(await stage(page).getAttribute('data-x'));
    expect(x1).toBeLessThan(x0);
    await page.keyboard.down('d');
    await tick(page, 300);
    await page.keyboard.up('d');
    expect(Number(await stage(page).getAttribute('data-x'))).toBeGreaterThan(x1);

    await tick(page, 2000);
    const running = await secs(page);
    expect(running).toBeLessThan(45);

    // Esc: 닫지 않고 멈춘다. 멈춘 동안은 시간이 흐르지 않는다
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect(stage(page)).toHaveAttribute('data-phase', 'paused');
    await expect(say(page)).toContainText('잠깐 멈췄어요');
    await expect(page.locator('#game-resume')).toBeFocused();
    const paused = await secs(page);
    await tick(page, 5000);
    expect(await secs(page)).toBe(paused);

    // Enter([이어 하기])로 이어 간다
    await page.keyboard.press('Enter');
    await tick(page, 1500);
    await expect(stage(page)).toHaveAttribute('data-phase', 'play');
    expect(await secs(page)).toBeLessThan(paused);

    // 한 판을 끝까지(하트를 다 잃어도 끝난다)
    await playToEnd(page, 46_000);
    await expect(stage(page)).toHaveAttribute('data-phase', 'over');
    const over = dialog.locator('#game-over');
    await expect(over).toBeVisible();
    await expect(over.locator('#game-final')).toHaveText(/^\d+$/);
    await expect(over).toContainText('승급 별');
    await expect(over.locator('#game-line')).toHaveText(/요[.!]$/);
    await expect(say(page)).toContainText('끝!');
    await expect(page.locator('#game-retry')).toBeFocused();
    // 놀이 점수는 돈이 아니다
    expect(await dialog.innerText()).not.toMatch(/\d\s*원/);
    // 최고 점수는 이 기기 편의 값에만(사용자 데이터에는 없다)
    const final = Number(await over.locator('#game-final').textContent());
    const stored = await page.evaluate(() => ({
      prefs: window.localStorage.getItem('hobong.prefs'),
      data: window.localStorage.getItem('hobong.data') ?? '',
    }));
    if (final > 0) expect(JSON.parse(stored.prefs ?? '{}').gameBest).toBe(final);
    expect(stored.data).not.toContain('gameBest');
    await over.getByRole('button', { name: '오늘의 놀이 추억 남기기' }).click();
    await expect(over.getByText('오늘 함께 놀았던 추억을 인생 앨범에 남겼어요!')).toBeVisible();
    await over.getByRole('button', { name: '오늘의 놀이 추억 남기기' }).click();
    await expect(over.getByText(/오늘의 교감은 이미 기록했어요/)).toBeVisible();
    const memories = await page.evaluate(
      () => JSON.parse(localStorage.getItem('hobong.life.v1') ?? '{}').memories,
    );
    expect(memories).toHaveLength(1);
    expect(memories[0].action).toBe('play');
    await page.locator('#game-retry').focus();
    // 포인터를 점수 칸(누를 것이 아닌 곳)에 둔다. 가리키는 대상이 바뀌어 커서가 한 번 맞추는 일은 여기서 끝낸다
    const quiet = await over.locator('#game-final').boundingBox();
    if (!quiet) throw new Error('점수 칸 없음');
    await page.mouse.move(quiet.x + 1, quiet.y + 1);
    // 끝나면 루프가 내려온다(다음 프레임을 청하지 않는다)
    await tick(page, 1000);
    await page.evaluate(() => {
      const w = window as unknown as { __frames: number };
      w.__frames = 0;
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => {
        w.__frames += 1;
        return raf(cb);
      };
    });
    // 같은 칸 안에서 포인터가 움직여도 뒤의 홈 무대 효과가 빈 프레임을 돌리지 않는다. WebKit 은 화면이
    // 바뀐 뒤 제 시간에 합성 포인터 사건을 보내므로, 움직임 줄이기에서 시차가 깨어나면 가끔 여기서 셌다(parallax.ts)
    await page.mouse.move(quiet.x + 3, quiet.y + 2, { steps: 3 });
    await tick(page, 2000);
    expect(await page.evaluate(() => (window as unknown as { __frames: number }).__frames)).toBe(0);

    // Enter 로 다시 하기: 새 판이 45초부터
    await page.keyboard.press('Enter');
    await tick(page, 50);
    await expect(stage(page)).toHaveAttribute('data-phase', 'play');
    await expect(page.locator('#game-time')).toContainText('45초');
    await expect(page.locator('#game-score')).toContainText('0점');

    // Esc 한 번은 멈춤, 한 번 더는 닫기. 포커스는 [쉬어 가기]로 돌아온다
    await page.keyboard.press('Escape');
    await expect(stage(page)).toHaveAttribute('data-phase', 'paused');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.locator('#status-game')).toBeFocused();
    expect(errors).toEqual([]);
    expect(requests).toEqual([]);
  });

  test('탭을 가리면 멈추고, 닫았다 다시 열면 첫 화면과 최고 기록이 보인다', async ({ page }) => {
    test.setTimeout(120_000);
    const dialog = await openGame(page, false);
    await page.locator('#game-start').click();
    await tick(page, 1000);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(stage(page)).toHaveAttribute('data-phase', 'paused');
    const paused = await secs(page);
    await tick(page, 3000);
    expect(await secs(page)).toBe(paused);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    // 돌아와도 저절로 이어 가지 않는다(사용자가 [이어 하기]를 누른다)
    await expect(stage(page)).toHaveAttribute('data-phase', 'paused');
    await page.locator('#game-resume').click();
    await playToEnd(page, 50_000);
    await expect(stage(page)).toHaveAttribute('data-phase', 'over');
    const final = Number(await page.locator('#game-final').textContent());
    await dialog.getByRole('button', { name: '닫기', exact: true }).last().click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('#status-game')).toBeFocused();

    await page.locator('#status-game').click();
    await expect(dialog).toBeVisible();
    await expect(stage(page)).toHaveAttribute('data-phase', 'ready');
    if (final > 0) await expect(dialog.locator('#game-intro')).toContainText(`${final}점`);
  });

  test('저장소가 막혀 있어도 끝까지 놀 수 있다', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = collectErrors(page);
    await openApp(page, { seed: seed() });
    await closeDialogs(page);
    await freezeClock(page);
    await page.evaluate(() => {
      const set = Storage.prototype.setItem;
      const get = Storage.prototype.getItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if (key === 'hobong.prefs') throw new Error('막힌 저장소');
        return set.call(this, key, value);
      };
      Storage.prototype.getItem = function (key: string) {
        if (key === 'hobong.prefs') throw new Error('막힌 저장소');
        return get.call(this, key);
      };
    });
    await page.locator('#status-game').click();
    await page.locator('#game-start').click();
    await playToEnd(page, 47_000);
    await expect(page.locator('#game-over')).toBeVisible();
    await expect(page.locator('#game-retry')).toBeFocused();
    expect(errors).toEqual([]);
  });

  test('휴대폰: 터치 단추를 누르고 있으면 걷고, 놀이판을 끌면 따라간다. 단추는 44px 이상', async ({
    page,
  }, info) => {
    test.skip(!info.project.use.hasTouch, '터치 기기 프로젝트에서만');
    const dialog = await openGame(page);
    // 360px 에서도 창이 가로로 넘치지 않는다
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.locator('#game-start').tap();
    await tick(page, 50);
    await expect(stage(page)).toHaveAttribute('data-phase', 'play');

    const right = dialog.getByRole('button', { name: '오른쪽으로' });
    const left = dialog.getByRole('button', { name: '왼쪽으로' });
    for (const button of [
      right,
      left,
      dialog.locator('#game-blast'),
      dialog.locator('#game-pause'),
    ]) {
      const box = await button.boundingBox();
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    const x0 = Number(await stage(page).getAttribute('data-x'));
    await right.dispatchEvent('pointerdown', {
      pointerId: 7,
      pointerType: 'touch',
      isPrimary: true,
    });
    await tick(page, 300);
    await right.dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true });
    const x1 = Number(await stage(page).getAttribute('data-x'));
    expect(x1).toBeGreaterThan(x0);
    // 떼면 멈춘다
    await tick(page, 300);
    expect(Number(await stage(page).getAttribute('data-x'))).toBe(x1);

    // 놀이판 왼쪽 끝을 누르고 있으면 그쪽으로 간다
    const canvas = stage(page).locator('canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('놀이판이 없다');
    const at = { clientX: box.x + 4, clientY: box.y + box.height / 2 };
    await canvas.dispatchEvent('pointerdown', { pointerId: 8, pointerType: 'touch', ...at });
    await tick(page, 800);
    await canvas.dispatchEvent('pointerup', { pointerId: 8, pointerType: 'touch', ...at });
    expect(Number(await stage(page).getAttribute('data-x'))).toBeLessThan(x0);

    // [멈춤] 단추
    await dialog.locator('#game-pause').tap();
    await expect(stage(page)).toHaveAttribute('data-phase', 'paused');
    await dialog.getByRole('button', { name: '그만하기' }).tap();
    await expect(dialog).toBeHidden();
  });
});

test('책상 정리 퍼즐은 끝나면 개인 기록을 기기에 보존한다', async ({ page }) => {
  const dialog = await openGame(page);
  await dialog.getByRole('button', { name: '책상 정리 퍼즐' }).click();
  const panel = dialog.getByRole('region', { name: '책상 정리 퍼즐' });
  for (let i = 0; i < 9; i++) await panel.getByRole('button', { name: '서류 상자' }).click();
  await expect(panel.getByText('완료! 300점')).toBeVisible();
  await panel.getByText('나의 상위 기록 5개', { exact: true }).click();
  await expect(panel.getByRole('listitem')).toHaveText('300점');
  await panel.getByRole('button', { name: '미니게임 선택으로' }).click();
  await dialog.getByRole('button', { name: '추억 짝 맞추기' }).click();
  await expect(
    dialog
      .getByRole('region', { name: '추억 짝 맞추기' })
      .getByRole('button', { name: /카드 \d+/ }),
  ).toHaveCount(12);
  await page.reload();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('hobong.game-records.v1') ?? '{}').sorting,
    ),
  ).toEqual([300]);
});
