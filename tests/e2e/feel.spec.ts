import { expect, test, type Page } from '@playwright/test';
import { APP_URL, collectErrors, fixture, openApp, tick } from './helpers.ts';

/**
 * 손맛(#25): ▶ 커서·눌리는 버튼·누를 때 조각·툴팁·호봉이 쓰다듬기·시차·탭 전환·도트 포인터.
 * 효과 층은 클릭을 가로채지 않고(aria-hidden·pointer-events:none), 움직임 줄이기면 움직임을 끈다.
 */

/** v7 저장본(손맛·소리 설정 칸이 있는 형식)에서 움직임 줄이기를 끄고 설정을 바꾼 것 */
function lively(extra: Record<string, unknown> = {}, reduce = false): string {
  const seed = JSON.parse(fixture('backup-v7.json')) as {
    data: { settings: Record<string, unknown> };
  };
  seed.data.settings = { ...seed.data.settings, reduceMotion: reduce, ...extra };
  return JSON.stringify(seed);
}

/** 효과 층 캔버스에서 칠해진 기기 픽셀 수(사각형 안, 뷰포트 CSS px) */
async function painted(page: Page, x = 0, y = 0, w = 0, h = 0): Promise<number> {
  return page.evaluate(
    ([x = 0, y = 0, w = 0, h = 0]) => {
      const canvas = document.querySelector<HTMLCanvasElement>('.fx-canvas');
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return 0;
      const dpr = canvas.width / innerWidth;
      const rx = Math.max(0, Math.floor(x * dpr));
      const ry = Math.max(0, Math.floor(y * dpr));
      const rw = Math.max(1, Math.floor((w || innerWidth) * dpr));
      const rh = Math.max(1, Math.floor((h || innerHeight) * dpr));
      const data = ctx.getImageData(rx, ry, rw, rh).data;
      let n = 0;
      for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) > 0) n += 1;
      return n;
    },
    [x, y, w, h],
  );
}

test.describe('손맛', () => {
  test('효과 층은 낭독기에 없고 클릭을 가로채지 않는다, ▶ 와 툴팁', async ({ page }) => {
    const errors = collectErrors(page);
    await openApp(page, { seed: lively(), hash: 'home' });
    const layer = page.locator('.fx-layer');
    await expect(layer).toHaveAttribute('aria-hidden', 'true');
    expect(await layer.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');

    // 마우스를 버튼에 올리면 ▶ 가 그 왼쪽에, 0.45초 뒤 툴팁
    const sound = page.locator('#sound-toggle');
    await sound.hover();
    await tick(page, 600);
    const cursor = page.locator('.fx-cursor');
    await expect(cursor).toBeVisible();
    const c = await cursor.boundingBox();
    const b = await sound.boundingBox();
    expect(c && b && c.x + c.width <= b.x).toBe(true);
    const tip = page.locator('.fx-tip');
    await expect(tip).toHaveText('소리 켜기');
    expect(await tip.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
    // ▶ 는 세 번만 깜빡이고 멈춘다(끝없이 깜빡이지 않는다)
    expect(
      await cursor.locator('svg').evaluate((el) => getComputedStyle(el).animationIterationCount),
    ).toBe('3');
    // Esc 는 툴팁만 닫고 흘려보낸다
    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();

    // 효과 층 위로 눌러도 아래 버튼이 눌린다
    await sound.click();
    await expect(sound).toHaveAttribute('aria-pressed', 'true');
    expect(errors).toEqual([]);
  });

  test('키보드: Tab 으로 ▶·툴팁, Enter 로 누른 모습, 호봉이 쓰다듬기', async ({ page }) => {
    await openApp(page, { seed: lively(), hash: 'home' });
    const turn = page.locator('#status-turn');
    await turn.focus();
    // focus() 는 :focus-visible 을 주지 않을 수 있다 — Tab 으로 옮겨 온다
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await tick(page, 300);
    await expect(page.locator('.fx-cursor')).toBeVisible();

    // 쓰다듬기: 단추 이름, Enter 로 한마디가 말풍선(aria-live)에 뜬다
    const pet = page.getByRole('button', { name: /^호봉이 쓰다듬기/ });
    const bubble = page.locator('#status .bubble');
    const before = await bubble.textContent();
    await pet.focus();
    await page.keyboard.press('Enter');
    await tick(page, 50);
    await expect(bubble).not.toHaveText(before ?? '');
    await tick(page, 3000);
    await expect(bubble).toHaveText(before ?? '');
  });

  test('누르면 3px 내려앉고 뗄 때 정수 px 로 튕긴다, 누른 자리에 조각', async ({ page }) => {
    await openApp(page, { seed: lively(), hash: 'home' });
    const turn = page.locator('#status-turn');
    const box = await turn.boundingBox();
    if (!box) throw new Error('버튼 없음');
    await page.mouse.move(box.x + 12, box.y + 12);
    await tick(page, 100);
    expect(await turn.evaluate((el) => getComputedStyle(el).transform)).toBe(
      'matrix(1, 0, 0, 1, 0, -1)',
    );
    await page.mouse.down();
    await tick(page, 32);
    expect(await turn.evaluate((el) => getComputedStyle(el).transform)).toBe(
      'matrix(1, 0, 0, 1, 0, 3)',
    );
    expect(await painted(page, box.x - 40, box.y - 60, box.width + 80, 120)).toBeGreaterThan(0);
    // 뗄 때 튕김: translate 는 정수 px 만
    await page.mouse.move(box.x - 200, box.y + 12);
    await page.mouse.up();
    const samples: string[] = [];
    for (let i = 0; i < 8; i += 1) {
      samples.push(await turn.evaluate((el) => getComputedStyle(el).translate));
      await tick(page, 16);
    }
    for (const value of samples) expect(value).toMatch(/^(none|0px|0px -?\d+px)$/);
    // 조각은 0.4초 안에 사라진다
    await tick(page, 500);
    expect(await painted(page)).toBe(0);
  });

  test('본문 빈 곳·글자 칸을 누르면 조각이 튀지 않는다, 설정에서 끄면 버튼에서도', async ({
    page,
  }) => {
    await openApp(page, { seed: lively(), hash: 'home' });
    await page.mouse.click(700, 880);
    await tick(page, 32);
    expect(await painted(page)).toBe(0);

    await openApp(page, { seed: lively({ sparkles: false }), hash: 'home' });
    const box = await page.locator('#status-turn').boundingBox();
    if (!box) throw new Error('버튼 없음');
    await page.mouse.move(box.x + 12, box.y + 12);
    await page.mouse.down();
    await tick(page, 32);
    expect(await painted(page)).toBe(0);
    await page.mouse.up();
  });

  test('탭을 바꾸면 본문만 짧은 도트 디졸브로 덮였다가 걷힌다', async ({ page }) => {
    await openApp(page, { seed: lively(), hash: 'home' });
    // 숫자 키로 바꾼다(탭을 누르면 그 자리에 누름 조각이 튀어 레일 쪽 칸이 칠해진다)
    await page.mouse.move(700, 880);
    // 짧은 연출은 테스트의 IPC·캔버스 읽기 시간에 따라 끝나면 안 된다.
    // 가짜 시계를 정지한 뒤 키를 누르고 tick 으로만 프레임을 진행한다.
    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(new Date(now + 1000));
    await page.keyboard.press('2');
    await tick(page, 20);
    const main = await page.locator('main').boundingBox();
    if (!main) throw new Error('본문 없음');
    // 디졸브(120ms) 동안 잘게 흘리며 본다. 엔진마다 첫 프레임이 오는 때가 달라(CI 의 WebKit 은 늦다)
    // 한 시점만 보면 놓친다. 그동안 본문은 한 번이라도 덮이고, 옆 레일은 한 번도 덮이지 않는다
    let covered = 0;
    for (let t = 20; t <= 120; t += 10) {
      covered = Math.max(covered, await painted(page, main.x, 120, main.width, 300));
      expect(await painted(page, 0, 0, main.x - 1, 900)).toBe(0);
      await tick(page, 10);
    }
    expect(covered).toBeGreaterThan(0);
    await tick(page, 200);
    expect(await painted(page)).toBe(0);
  });

  test('홈 무대의 시차: 마우스 반대쪽으로 정수 px', async ({ page }) => {
    await openApp(page, { seed: lively(), hash: 'home' });
    const layers = page.locator('#status .fx-parallax > div');
    await expect(layers).toHaveCount(3);
    await page.mouse.move(5, 450, { steps: 4 });
    await tick(page, 600);
    const shifted = await layers.first().evaluate((el) => el.style.transform);
    // 정수 px 만. Firefox 는 세로가 0 이면 'translate(2px)'로 줄여 적는다
    expect(shifted).toMatch(/^translate\(\d+px(, -?\d+px)?\)$/);
  });

  test('홈 시차: 같은 테마 알림은 배경을 다시 인코딩하지 않는다', async ({ page }) => {
    await openApp(page, { seed: lively({}, true), hash: 'home' });
    await expect(page.locator('#status .fx-parallax > div')).toHaveCount(3);
    await tick(page, 600);
    const calls = await page.evaluate(async () => {
      const root = document.documentElement;
      const theme = root.getAttribute('data-theme');
      if (theme === null) throw new Error('테마 없음');
      const original = HTMLCanvasElement.prototype.toDataURL;
      let count = 0;
      HTMLCanvasElement.prototype.toDataURL = function (...args) {
        count += 1;
        return original.apply(this, args);
      };
      try {
        root.setAttribute('data-theme', theme);
        await Promise.resolve();
        return count;
      } finally {
        HTMLCanvasElement.prototype.toDataURL = original;
      }
    });
    expect(calls).toBe(0);
  });

  test('눈 따라오기: 기본 눈이면 마우스 쪽을 보고, 올리면 웃는다(시계를 세우고 견준다)', async ({
    page,
  }) => {
    // 지친 모습(마지막 연가가 90일 넘게 전)이면 눈이 따라오지 않으므로 가까운 연가를 하나 둔다
    const seed = JSON.parse(lively()) as { data: { leave: { records: unknown[] } } };
    seed.data.leave.records.push({
      id: 'r-near',
      date: '2026-11-20',
      hours: 8,
      kind: 'day',
      memo: '',
      pool: 'annual',
    });
    await openApp(page, { seed: JSON.stringify(seed), hash: 'home' });
    await expect(page.locator('#status .win-title')).toContainText('근무 중');
    const sprite = page.locator('#status .pet canvas');
    const shot = () => sprite.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
    // 시계를 돌리지 않으면 숨쉬기·깜빡임 박자가 그대로라, 그림이 다르면 눈 때문이다
    await page.mouse.move(5, 450, { steps: 3 });
    const left = await shot();
    await page.mouse.move(1270, 450, { steps: 3 });
    const right = await shot();
    expect(right).not.toBe(left);
    const box = await sprite.boundingBox();
    if (!box) throw new Error('호봉이 없음');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 3 });
    const smile = await shot();
    expect(smile).not.toBe(right);
    expect(smile).not.toBe(left);
  });

  test('도트 커서 끄기: ▶ 가 나오지 않고 기기 포인터', async ({ page }) => {
    await openApp(page, { seed: lively({ pointer: 'system' }), hash: 'home' });
    await expect(page.locator('html')).toHaveAttribute('data-cursor', 'system');
    await page.locator('#status-turn').hover();
    await tick(page, 400);
    await expect(page.locator('.fx-cursor')).toBeHidden();
    expect(await page.locator('body').evaluate((el) => getComputedStyle(el).cursor)).toBe('auto');

    await openApp(page, { seed: lively({ pointer: 'pixel' }), hash: 'home' });
    expect(await page.locator('body').evaluate((el) => getComputedStyle(el).cursor)).toContain(
      'data:image/png',
    );
  });

  test('움직임 줄이기: 조각·시차·전환·튕김 없음, 쓰다듬기는 한마디만', async ({ page }) => {
    await openApp(page, { seed: lively({}, true), hash: 'home' });
    const turn = page.locator('#status-turn');
    const box = await turn.boundingBox();
    if (!box) throw new Error('버튼 없음');
    await page.mouse.move(box.x + 12, box.y + 12);
    await page.mouse.down();
    await tick(page, 32);
    expect(await turn.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
    expect(await painted(page)).toBe(0);
    await page.mouse.move(5, 450);
    await page.mouse.up();
    await tick(page, 600);
    for (const t of await page
      .locator('#status .fx-parallax > div')
      .evaluateAll((els) => els.map((el) => (el as HTMLElement).style.transform)))
      expect(t).toBe('');
    await page.locator('.tab', { hasText: '연가' }).click();
    await tick(page, 20);
    expect(await painted(page)).toBe(0);
  });

  test('성능: 상호작용 중 평균 프레임 18ms 미만, 가만히 5초 뒤 루프가 쉰다', async ({
    page,
    browserName,
  }) => {
    // WebKit의 소프트웨어 렌더링에서는 120회 실제 포인터 전달에 30초 이상 걸릴 수 있다.
    // 시험 실행 시간만 분리하고 아래 프레임·유휴 합격 조건과 입력 횟수는 그대로 둔다.
    if (browserName === 'webkit') test.setTimeout(90_000);
    // 실제 시계로 잰다(가짜 시계는 프레임을 흉내만 낸다)
    await page.addInitScript(() => {
      const w = window as unknown as { __raf: number };
      w.__raf = 0;
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => {
        w.__raf += 1;
        return raf(cb);
      };
    });
    await page.goto(`${APP_URL}#home`);
    await page.evaluate((v) => window.localStorage.setItem('hobong.data', v), lively());
    await page.reload();
    await page.locator('#status .pet').waitFor();
    await page.waitForTimeout(1500);
    const pet = await page.locator('#status .pet').boundingBox();
    if (!pet) throw new Error('호봉이 없음');
    // 재기: 무대 둘레로 마우스를 돌리며 이따금 누른다
    await page.evaluate(() => {
      const w = window as unknown as { __frames: number[]; __stop: boolean };
      w.__frames = [];
      w.__stop = false;
      let last = 0;
      const loop = (t: number) => {
        if (last) w.__frames.push(t - last);
        last = t;
        if (!w.__stop) requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
    const cx = pet.x + pet.width / 2;
    const cy = pet.y + pet.height / 2;
    for (let i = 0; i < 40; i += 1) {
      const a = (i / 40) * Math.PI * 4;
      await page.mouse.move(cx + Math.cos(a) * 220, cy + Math.sin(a) * 160, { steps: 3 });
      if (i % 8 === 0) await page.mouse.click(cx, cy);
    }
    const frames = await page.evaluate(() => {
      const w = window as unknown as { __frames: number[]; __stop: boolean };
      w.__stop = true;
      return w.__frames;
    });
    const mean = frames.reduce((a, b) => a + b, 0) / frames.length;
    expect(frames.length).toBeGreaterThan(30);
    // 프레임 시간은 Chromium 에서만 잰다. CI 의 헤드리스 WebKit 은 화면 동기 없이 소프트웨어로 그려
    // 빈 페이지도 프레임이 80ms 를 넘는다(앱과 상관없는 환경 값). 루프가 쉬는지는 모든 엔진에서 본다
    if (browserName === 'chromium') expect(mean).toBeLessThan(18);

    // 가만히 5초 뒤: 1초 동안 프레임 요청이 하나도 없다(공용 루프가 멈췄다)
    await page.mouse.move(cx + 400, cy);
    await page.waitForTimeout(5200);
    const before = await page.evaluate(() => (window as unknown as { __raf: number }).__raf);
    await page.waitForTimeout(1000);
    const after = await page.evaluate(() => (window as unknown as { __raf: number }).__raf);
    expect(after - before).toBe(0);
  });
});

test.describe('손맛 — 터치', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('터치로 누르면 조각과 쓰다듬기, ▶·툴팁·시차는 없다', async ({ page }) => {
    await openApp(page, { seed: lively(), hash: 'home' });
    const pet = page.locator('#status .pet');
    const box = await pet.boundingBox();
    if (!box) throw new Error('호봉이 없음');
    const bubble = page.locator('#status .bubble');
    const before = await bubble.textContent();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await tick(page, 40);
    await expect(bubble).not.toHaveText(before ?? '');
    await expect(page.locator('.fx-cursor')).toBeHidden();
    await expect(page.locator('.fx-tip')).toBeHidden();
    for (const t of await page
      .locator('#status .fx-parallax > div')
      .evaluateAll((els) => els.map((el) => (el as HTMLElement).style.transform)))
      expect(t).toBe('');
  });
});
