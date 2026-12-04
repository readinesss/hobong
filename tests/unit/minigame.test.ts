/**
 * 쉬어 가기 미니게임 '호봉이 결재 받기'(#55): 규칙(시드·걸음·내려오기·받기·콤보·도장 쾅·구름·끝), 글, 최고 점수 저장값.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePrefs } from '../../src/lib/app/prefs.svelte.ts';
import { CUE_HAPTICS } from '../../src/lib/app/haptics.ts';
import { CUE_SOUNDS } from '../../src/lib/app/sound.svelte.ts';
import {
  advance,
  BLAST_POINTS,
  CATCH_Y,
  difficulty,
  FIELD_W,
  FLOOR_Y,
  GRACE_MS,
  HEARTS,
  HURT_MS,
  MAX_CATCHUP_MS,
  multiplier,
  newGame,
  nextRandom,
  NO_INPUT,
  PLAYER_MAX_X,
  PLAYER_MIN_X,
  POINTS,
  ROUND_MS,
  RUSH_MS,
  SAFE_BONUS,
  STAMP_MAX,
  step,
  STEP_MS,
  type GameState,
  type Item,
  type ItemKind,
} from '../../src/lib/game/catch.ts';
import {
  endAnnouncement,
  endLine,
  GAME_HOWTO,
  GAME_KEYS,
  GAME_TITLE,
  ITEM_NAMES,
  SAY,
} from '../../src/lib/game/copy.ts';

/** 내려오기를 멈춘 판(물건은 시험이 직접 놓는다) */
function quiet(seed = 1): GameState {
  const s = newGame(seed);
  s.spawnIn = Number.POSITIVE_INFINITY;
  return s;
}

function drop(s: GameState, kind: ItemKind, x: number, y: number, vy = 60): Item {
  const item: Item = { id: s.nextId, kind, x, y, vy, baseX: x, phase: 0 };
  s.nextId += 1;
  s.items.push(item);
  return item;
}

/** 머리 줄 바로 위에 놓아 다음 걸음에 받게 한다 */
function catchOne(s: GameState, kind: Exclude<ItemKind, 'cloud'>) {
  drop(s, kind, s.x, CATCH_Y - 0.5);
  return step(s);
}

describe('미니게임: 시드와 걸음', () => {
  it('같은 시드·같은 입력이면 같은 판이 된다(다른 시드는 다르다)', () => {
    const run = (seed: number) => {
      const s = newGame(seed);
      for (let i = 0; i < 1200; i += 1)
        step(s, { ...NO_INPUT, left: i % 300 < 120, right: i % 300 > 200 });
      return JSON.stringify(s);
    };
    expect(run(42)).toBe(run(42));
    expect(run(42)).not.toBe(run(43));
  });

  it('난수는 0 이상 1 미만이고 시드 0 도 돈다', () => {
    let seed = newGame(0).seed;
    expect(seed).toBe(1);
    for (let i = 0; i < 500; i += 1) {
      const r = nextRandom(seed);
      expect(r.value).toBeGreaterThanOrEqual(0);
      expect(r.value).toBeLessThan(1);
      seed = r.seed;
    }
  });

  it('advance 는 흐른 시간을 고정 걸음으로 쪼개고 자투리를 넘긴다. 한 번에 따라잡는 시간은 묶는다', () => {
    const s = quiet();
    advance(s, NO_INPUT, STEP_MS * 2.5);
    expect(s.t).toBeCloseTo(STEP_MS * 2, 6);
    expect(s.carry).toBeCloseTo(STEP_MS * 0.5, 6);
    advance(s, NO_INPUT, STEP_MS * 0.5);
    expect(s.t).toBeCloseTo(STEP_MS * 3, 6);
    const before = s.t;
    advance(s, NO_INPUT, 10_000);
    expect(s.t - before).toBeLessThanOrEqual(MAX_CATCHUP_MS + 1e-6);
  });

  it('걷기: 좌우 키로 움직이고 판 밖으로 나가지 않는다. 끌기는 가려는 자리까지만 간다', () => {
    const s = quiet();
    const x0 = s.x;
    for (let i = 0; i < 30; i += 1) step(s, { ...NO_INPUT, right: true });
    expect(s.x).toBeGreaterThan(x0);
    expect(s.facing).toBe(1);
    for (let i = 0; i < 300; i += 1) step(s, { ...NO_INPUT, left: true });
    expect(s.x).toBe(PLAYER_MIN_X);
    for (let i = 0; i < 300; i += 1) step(s, { ...NO_INPUT, right: true });
    expect(s.x).toBe(PLAYER_MAX_X);
    for (let i = 0; i < 120; i += 1) step(s, { ...NO_INPUT, target: 50 });
    expect(s.x).toBeCloseTo(50, 3);
    expect(s.moving).toBe(false);
  });
});

describe('미니게임: 내려오기와 난이도', () => {
  it('시간이 갈수록 더 자주·더 빨리, 구름이 늘고, 막판에는 별이 잦다', () => {
    const early = difficulty(GRACE_MS);
    const late = difficulty(ROUND_MS - RUSH_MS - 1);
    const rush = difficulty(ROUND_MS - 1);
    expect(late.interval).toBeLessThan(early.interval);
    expect(late.speed).toBeGreaterThan(early.speed);
    expect(late.cloud).toBeGreaterThan(early.cloud);
    expect(rush.star).toBeGreaterThan(late.star);
    expect(difficulty(0).cloud).toBe(0);
    expect(difficulty(GRACE_MS - 1).cloud).toBe(0);
  });

  it('처음 몇 초는 구름 없이 서류만 내려오고, 한 판 동안 네 가지가 모두 나온다', () => {
    const seen = new Map<ItemKind, number>();
    const s = newGame(7);
    let firstCloud = Number.POSITIVE_INFINITY;
    let lastId = 0;
    while (s.phase === 'play') {
      // 구름을 맞지 않게 하트를 채워 둔다(내려오는 것만 본다)
      s.hearts = HEARTS;
      step(s);
      for (const item of s.items)
        if (item.id > lastId) {
          lastId = item.id;
          seen.set(item.kind, (seen.get(item.kind) ?? 0) + 1);
          if (item.kind === 'cloud') firstCloud = Math.min(firstCloud, s.t);
        }
    }
    expect(firstCloud).toBeGreaterThanOrEqual(GRACE_MS);
    for (const kind of ['paper', 'stamp', 'star', 'cloud'] as const)
      expect(seen.get(kind) ?? 0, kind).toBeGreaterThan(0);
    // 45초에 대략 60~120개(간격 900→420ms)
    expect(lastId).toBeGreaterThan(50);
    expect(lastId).toBeLessThan(140);
  });

  it('물건은 판 안쪽 x 에서 시작한다', () => {
    const s = newGame(99);
    for (let i = 0; i < 2000 && s.phase === 'play'; i += 1) {
      s.hearts = HEARTS;
      step(s);
      for (const item of s.items) {
        expect(item.x).toBeGreaterThanOrEqual(0);
        expect(item.x).toBeLessThanOrEqual(FIELD_W);
      }
    }
  });
});

describe('미니게임: 받기·놓치기·콤보', () => {
  it('서류 가장자리와 받는 영역에 늦게 진입한 서류도 한 번만 받는다', () => {
    const s = quiet();
    drop(s, 'paper', s.x + 22, CATCH_Y + 5);
    expect(step(s).filter((e) => e.type === 'catch')).toHaveLength(1);
    expect(step(s).filter((e) => e.type === 'catch')).toHaveLength(0);
    drop(s, 'paper', s.x + 27, CATCH_Y + 8);
    expect(step(s).filter((e) => e.type === 'catch')).toHaveLength(0);
    expect(
      step(s, { ...NO_INPUT, target: s.x + 30 }).filter((e) => e.type === 'catch'),
    ).toHaveLength(1);
    expect(s.caught).toBe(2);
  });
  it('10연속 받으면 하트 한 칸을 회복한다', () => {
    const s = quiet();
    s.hearts = 1;
    for (let i = 0; i < 10; i++) catchOne(s, 'paper');
    expect(s.hearts).toBe(2);
  });
  it('머리 높이에서 받으면 점수·콤보가 오르고, 멀리 떨어지면 받지 못하고 바닥에 닿아 콤보가 끊긴다', () => {
    const s = quiet();
    const events = catchOne(s, 'paper');
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'catch', kind: 'paper', points: 10 }),
    );
    expect(s.score).toBe(POINTS.paper);
    expect(s.combo).toBe(1);
    expect(s.items).toHaveLength(0);

    drop(s, 'paper', s.x + 40, CATCH_Y - 0.5);
    step(s);
    expect(s.items).toHaveLength(1);
    expect(s.combo).toBe(1);
    const misses = [];
    for (let i = 0; i < 120 && s.items.length > 0; i += 1) misses.push(...step(s));
    expect(misses).toContainEqual(expect.objectContaining({ type: 'miss', kind: 'paper' }));
    expect(s.combo).toBe(0);
    expect(s.bestCombo).toBe(1);
  });

  it('승급 별은 50점이고 놓쳐도 콤보가 끊기지 않는다', () => {
    const s = quiet();
    catchOne(s, 'star');
    expect(s.score).toBe(POINTS.star);
    expect(s.stars).toBe(1);
    drop(s, 'star', s.x + 50, FLOOR_Y - 1);
    const events = step(s);
    expect(events).toContainEqual(expect.objectContaining({ type: 'miss', kind: 'star' }));
    expect(s.combo).toBe(1);
  });

  it('배수: 5개마다 한 칸, 최대 ×4. 배수가 오르면 알린다', () => {
    expect([0, 4, 5, 9, 10, 15, 99, -3].map(multiplier)).toEqual([1, 1, 2, 2, 3, 4, 4, 1]);
    const s = quiet();
    let total = 0;
    for (let i = 1; i <= 5; i += 1) {
      const events = catchOne(s, 'paper');
      total += POINTS.paper * multiplier(i);
      if (i === 5) expect(events).toContainEqual({ type: 'mult', mult: 2 });
      else expect(events.some((e) => e.type === 'mult')).toBe(false);
    }
    expect(s.score).toBe(total);
    expect(s.score).toBe(4 * 10 + 20);
  });

  it('도장을 받으면 쾅이 한 칸 찬다(최대 3)', () => {
    const s = quiet();
    for (let i = 0; i < 5; i += 1) catchOne(s, 'stamp');
    expect(s.stamps).toBe(STAMP_MAX);
  });
});

describe('미니게임: 야근 구름과 도장 쾅', () => {
  it('구름에 부딪히면 하트를 잃고 콤보가 끊긴다. 잠깐은 다시 맞지 않는다', () => {
    const s = quiet();
    catchOne(s, 'paper');
    drop(s, 'cloud', s.x, FLOOR_Y - 20, 0);
    const events = step(s);
    expect(events).toContainEqual(expect.objectContaining({ type: 'hit', hearts: HEARTS - 1 }));
    expect(s.hearts).toBe(HEARTS - 1);
    expect(s.combo).toBe(0);
    expect(s.hurt).toBeGreaterThan(0);
    drop(s, 'cloud', s.x, FLOOR_Y - 20, 0);
    step(s);
    expect(s.hearts).toBe(HEARTS - 1);
    // 무적이 끝나면 다시 맞는다
    for (let t = 0; t < HURT_MS; t += STEP_MS) step(s);
    expect(s.hearts).toBe(HEARTS - 2);
  });

  it('구름이 멀리 있으면 맞지 않고, 바닥에 닿으면 사라진다', () => {
    const s = quiet();
    drop(s, 'cloud', s.x + 50, FLOOR_Y - 10, 120);
    for (let i = 0; i < 30; i += 1) step(s);
    expect(s.hearts).toBe(HEARTS);
    expect(s.items).toHaveLength(0);
  });

  it('도장 쾅: 도장이 있으면 구름을 모두 걷어 내고 점수를 준다. 없으면 아무 일 없다', () => {
    const s = quiet();
    drop(s, 'cloud', 20, 30, 0);
    drop(s, 'cloud', 100, 40, 0);
    drop(s, 'paper', 60, 20, 0);
    expect(step(s, { ...NO_INPUT, blast: true }).some((e) => e.type === 'blast')).toBe(false);
    expect(s.items).toHaveLength(3);
    s.stamps = 2;
    const events = step(s, { ...NO_INPUT, blast: true });
    expect(events).toContainEqual({ type: 'blast', cleared: 2, points: 2 * BLAST_POINTS });
    expect(s.stamps).toBe(1);
    expect(s.items.map((i) => i.kind)).toEqual(['paper']);
    expect(s.score).toBe(2 * BLAST_POINTS);
  });

  it('advance 안에서 쾅은 한 번만 쓴다', () => {
    const s = quiet();
    s.stamps = 3;
    drop(s, 'cloud', 20, 30, 0);
    advance(s, { ...NO_INPUT, blast: true }, STEP_MS * 4);
    expect(s.stamps).toBe(2);
  });
});

describe('미니게임: 끝', () => {
  it('하트를 다 잃으면 끝나고 칼퇴 보너스는 없다', () => {
    const s = quiet();
    s.hearts = 1;
    drop(s, 'cloud', s.x, FLOOR_Y - 20, 0);
    const events = step(s);
    expect(events).toContainEqual({ type: 'end', reason: 'hearts' });
    expect(s.phase).toBe('over');
    expect(s.bonus).toBe(0);
    expect(step(s)).toEqual([]);
  });

  it('45초를 버티면 남은 하트만큼 칼퇴 보너스. 막판 10초에 한 번 알린다', () => {
    const s = quiet();
    s.score = 100;
    const all = [];
    while (s.phase === 'play') all.push(...step(s));
    expect(all.filter((e) => e.type === 'rush')).toHaveLength(1);
    expect(all.at(-1)).toEqual({ type: 'end', reason: 'time' });
    expect(s.t).toBeGreaterThanOrEqual(ROUND_MS);
    expect(s.t).toBeLessThan(ROUND_MS + STEP_MS);
    expect(s.bonus).toBe(HEARTS * SAFE_BONUS);
    expect(s.score).toBe(100 + HEARTS * SAFE_BONUS);
  });

  it('아무것도 하지 않아도 한 판은 반드시 끝난다(여러 시드)', () => {
    for (const seed of [1, 2, 3, 1234, 987654]) {
      const s = newGame(seed);
      let n = 0;
      while (s.phase === 'play' && n < 5000) {
        step(s);
        n += 1;
      }
      expect(s.phase).toBe('over');
      expect(s.score).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('미니게임: 글과 신호', () => {
  const all = [
    GAME_TITLE,
    GAME_KEYS,
    ...GAME_HOWTO,
    ...Object.values(ITEM_NAMES),
    SAY.start,
    SAY.rush,
    SAY.resumed,
    SAY.hit(2),
    SAY.hit(0),
    SAY.blast(0),
    SAY.blast(3),
    SAY.paused(120),
  ];
  const ends = [0, 50, 320, 650, 1000].flatMap((score) =>
    (['time', 'hearts'] as const).flatMap((reason) =>
      [true, false].map((newBest) => ({ score, reason, newBest, stars: score > 300 ? 2 : 0 })),
    ),
  );

  it('점수는 점·별이다: 돈(원)·봉급·연가 말을 쓰지 않는다', () => {
    for (const text of [
      ...all,
      ...ends.map(endLine),
      ...ends.map((e) => endAnnouncement({ ...e, bestCombo: 3, bonus: 0 })),
    ]) {
      expect(text, text).not.toMatch(/\d\s*원|만\s*원|봉급|월급|연가|수당/);
    }
    // 화면에도 '원'으로 끝나는 숫자가 없다(소스의 글자 그대로)
    const ui = readFileSync('src/screens/home/GameDialog.svelte', 'utf8');
    expect(ui).not.toMatch(/\}\s*원|\d\s*원/);
  });

  it('호봉이 한마디는 해요체다(합쇼체를 섞지 않는다)', () => {
    for (const line of ends.map(endLine)) {
      expect(line).toMatch(/요[.!]$/);
      expect(line).not.toMatch(/습니다|ㅂ니다/);
    }
    for (const line of [...GAME_HOWTO, SAY.start, SAY.rush]) expect(line).not.toMatch(/습니다/);
  });

  it('끝 한마디는 결과에 따라 고르고, 같은 결과면 같은 말이다', () => {
    const a = endLine({ score: 950, reason: 'time', newBest: false, stars: 2 });
    expect(a).toBe(endLine({ score: 950, reason: 'time', newBest: false, stars: 2 }));
    expect(a).not.toBe(endLine({ score: 10, reason: 'time', newBest: false, stars: 0 }));
    expect(endLine({ score: 10, reason: 'hearts', newBest: false, stars: 0 })).toContain(
      '야근 구름',
    );
    // 첫 판의 낮은 점수에 '새 기록' 자랑을 하지 않는다
    expect(endLine({ score: 40, reason: 'hearts', newBest: true, stars: 0 })).not.toContain(
      '새 기록',
    );
    expect(endLine({ score: 400, reason: 'time', newBest: true, stars: 0 })).toContain('새 기록');
  });

  it('소리·진동은 신호 표로만: 받기·별·부딪힘·쾅·끝', () => {
    for (const cue of ['game-catch', 'game-star', 'game-hit', 'game-blast', 'game-end'] as const)
      expect(CUE_SOUNDS[cue], cue).toBeDefined();
    // 받을 때마다 울리지 않는다
    expect(CUE_HAPTICS['game-catch']).toBeUndefined();
    expect(CUE_HAPTICS['game-hit']).toBeDefined();
    // 이어 받을수록 오르는 다섯 자리를 돈다
    const variant = CUE_SOUNDS['game-catch']?.variant;
    expect(
      [1, 2, 5, 6].map((combo) => variant?.({ name: 'game-catch', detail: { combo } })),
    ).toEqual([0, 1, 4, 0]);
  });
});

describe('미니게임 최고 점수(hobong.prefs gameBest)', () => {
  it('0 보다 큰 정수만 받고, 다른 값은 버린다(다른 편의 값은 그대로)', () => {
    expect(parsePrefs('{"gameBest":420,"turnAuto":false}')).toEqual({
      gameBest: 420,
      turnAuto: false,
    });
    for (const bad of ['-5', '0', '3.5', '"420"', '1e9', 'null', 'true'])
      expect(parsePrefs(`{"gameBest":${bad}}`), bad).toEqual({});
  });
});
