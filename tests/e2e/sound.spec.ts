import { expect, test, type Page } from '@playwright/test';
import { collectErrors, fixture, makeSeed, openApp, storedData, tick } from './helpers.ts';

/**
 * 소리(#24): 기본 꺼짐, 켠 그 누름 안에서만 AudioContext 를 만든다, 탭을 가리면 멈춘다.
 * AudioContext 는 가짜로 가로채 센다(만든 수·resume·suspend·close). 소리 자체는 귀로 확인한다(docs/PLAN.md 부록 R).
 */

async function spyAudio(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as {
      __audio: { made: number; suspend: number; resume: number; states: string[] };
      AudioContext: typeof AudioContext;
    };
    w.__audio = { made: 0, suspend: 0, resume: 0, states: [] };
    const Real = window.AudioContext;
    // 상태(state)는 앱이 부른 resume·suspend 를 따라 정한다. 헤드리스 브라우저에는 소리 장치가 없어
    // 진짜 상태가 'running' 이 되지 않기도 하므로(CI 의 Firefox), 엔진과 상관없이 앱의 동작만 견준다
    // 브라우저가 부모 생성자 안에서 state 를 읽을 수 있어 비공개 칸(#) 대신 바깥 표에 둔다
    const states = new WeakMap<object, AudioContextState>();
    class Spy extends Real {
      constructor(options?: AudioContextOptions) {
        super(options);
        w.__audio.made += 1;
      }
      override get state(): AudioContextState {
        return states.get(this) ?? 'suspended';
      }
      override suspend(): Promise<void> {
        w.__audio.suspend += 1;
        states.set(this, 'suspended');
        w.__audio.states.push('suspended');
        return super.suspend().catch(() => undefined);
      }
      override resume(): Promise<void> {
        w.__audio.resume += 1;
        states.set(this, 'running');
        w.__audio.states.push('running');
        return super.resume().catch(() => undefined);
      }
    }
    w.AudioContext = Spy;
  });
}

async function audio(page: Page) {
  return page.evaluate(
    () =>
      (window as unknown as { __audio: { made: number; suspend: number; resume: number } }).__audio,
  );
}

/** 탭을 가린 것처럼(document.hidden) 하고 visibilitychange 를 보낸다 */
async function setHidden(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (h ? 'hidden' : 'visible'),
    });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

test.describe('소리', () => {
  test('기본은 꺼짐: 여기저기 눌러도 AudioContext 를 만들지 않는다', async ({ page }) => {
    await spyAudio(page);
    const errors = collectErrors(page);
    const requests: string[] = [];
    page.on('request', (r) => {
      if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) requests.push(r.url());
    });
    await openApp(page, { seed: makeSeed(), hash: 'home' });
    const sound = page.locator('#sound-toggle');
    await expect(sound).toHaveAttribute('aria-pressed', 'false');
    await page.locator('#status-turn').click();
    await page.keyboard.press('Escape');
    for (const name of ['연가', '업적', '설정', '홈']) {
      await page.locator('.tab', { hasText: name }).click();
      await tick(page, 300);
    }
    await page.locator('#status .pet').click();
    await tick(page, 500);
    expect((await audio(page)).made).toBe(0);
    expect(requests).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('머리줄 단추로 켜면 그 누름 안에서 만들고, 탭을 가리면 멈춘다, 끄면 저장', async ({
    page,
  }) => {
    await spyAudio(page);
    const errors = collectErrors(page);
    const violations: string[] = [];
    await page.exposeFunction('__csp', (v: string) => violations.push(v));
    await page.addInitScript(() =>
      document.addEventListener('securitypolicyviolation', (e) =>
        (window as unknown as { __csp: (v: string) => void }).__csp(e.violatedDirective),
      ),
    );
    await openApp(page, { seed: makeSeed(), hash: 'home' });
    const sound = page.locator('#sound-toggle');
    await sound.click();
    await expect(sound).toHaveAttribute('aria-pressed', 'true');
    await expect(sound).toContainText('소리 켬');
    expect((await audio(page)).made).toBe(1);
    const saved = await storedData(page);
    expect([saved?.settings.sound.sfx, saved?.settings.sound.bgm]).toEqual([true, true]);
    await tick(page, 300);

    // 탭을 가리면 멈추고(suspend), 돌아오면 이어서(resume)
    const before = await audio(page);
    await setHidden(page, true);
    await tick(page, 100);
    const hidden = await audio(page);
    expect(hidden.suspend).toBeGreaterThan(before.suspend);
    await setHidden(page, false);
    await tick(page, 100);
    expect((await audio(page)).resume).toBeGreaterThan(hidden.resume);

    // 다시 누르면 둘 다 끄고, 다음에 켤 때 그대로 켠다(이 기기에서만 기억)
    await sound.click();
    await expect(sound).toHaveAttribute('aria-pressed', 'false');
    const off = await storedData(page);
    expect([off?.settings.sound.sfx, off?.settings.sound.bgm]).toEqual([false, false]);
    expect((await audio(page)).made).toBe(1);
    expect(violations).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('설정 > 소리: 스위치(role=switch)·크기·곡, 효과음만 켜도 만들어진다', async ({ page }) => {
    await spyAudio(page);
    await openApp(page, { seed: makeSeed(), hash: 'settings' });
    const win = page.locator('#set-sound');
    const sfx = win.getByRole('switch', { name: /효과음/ });
    const bgm = win.getByRole('switch', { name: /배경음악/ });
    await expect(sfx).not.toBeChecked();
    await expect(bgm).not.toBeChecked();
    expect((await audio(page)).made).toBe(0);
    await sfx.check();
    expect((await audio(page)).made).toBe(1);
    let saved = await storedData(page);
    expect([saved?.settings.sound.sfx, saved?.settings.sound.bgm]).toEqual([true, false]);

    // 크기: 손을 떼면 저장(5 단위)
    const master = win.getByRole('slider', { name: '전체 크기' });
    await master.fill('40');
    saved = await storedData(page);
    expect(saved?.settings.sound.master).toBe(40);

    // 곡 고르기
    await win.getByRole('radio', { name: '밤 곡' }).click();
    saved = await storedData(page);
    expect(saved?.settings.sound.bgmTrack).toBe('night');

    await sfx.uncheck();
    saved = await storedData(page);
    expect(saved?.settings.sound.sfx).toBe(false);
    // 머리줄 단추는 설정과 같은 값을 보인다
    await expect(page.locator('#sound-toggle')).toHaveAttribute('aria-pressed', 'false');
  });

  test('켜 둔 사람은 다시 열면 첫 누름에서 깨운다(열기만 해서는 만들지 않는다)', async ({
    page,
  }) => {
    await spyAudio(page);
    const seed = JSON.parse(fixture('backup-v7.json')) as {
      data: { settings: Record<string, unknown> };
    };
    seed.data.settings.sound = {
      sfx: true,
      bgm: false,
      master: 80,
      sfxVolume: 80,
      bgmVolume: 50,
      bgmTrack: 'auto',
    };
    await openApp(page, { seed: JSON.stringify(seed), hash: 'home' });
    await tick(page, 1000);
    expect((await audio(page)).made).toBe(0);
    await page.locator('#status .pet').click();
    expect((await audio(page)).made).toBe(1);
  });
});
