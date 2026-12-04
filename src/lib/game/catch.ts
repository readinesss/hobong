/**
 * 쉬어 가기 미니게임 '호봉이 결재 받기'(#55)의 규칙. 그리기·소리·키와 떨어진 순수 모듈이다.
 *
 * - 호봉이가 바닥을 오가며 위에서 떨어지는 결재 서류·도장·승급 별을 받고, 야근 구름은 피한다.
 * - 한 판은 45초. 하트 세 개를 모두 잃어도 끝난다. 끝까지 버티면 남은 하트만큼 '칼퇴 보너스'.
 * - 받을 때마다 연속 받기(콤보)가 이어지고, 5개마다 배수가 한 칸(최대 ×4) 오른다.
 *   서류·도장을 바닥에 떨어뜨리거나 구름에 부딪히면 콤보가 끊긴다(별은 놓쳐도 끊기지 않는다 — 보너스라서).
 * - 도장을 받으면 '도장 쾅'이 한 칸(최대 3) 찬다. 쓰면 화면의 야근 구름을 모두 걷어 낸다.
 * - 시간이 갈수록 더 자주, 더 빨리 떨어지고 구름이 늘어난다. 마지막 10초는 '막판'(별이 잦아진다).
 * - 점수는 '점'이다. 돈·봉급·연가 계산과 아무 관계가 없다.
 *
 * 결정적: 같은 시드·같은 입력이면 늘 같은 판이 된다. 시간은 고정 간격(STEP_MS)으로만 흐른다(advance 가 쪼갠다).
 */

/** 놀이판 크기(그림 픽셀). 화면에는 정수배로 키워 그린다 */
export const FIELD_W = 144;
export const FIELD_H = 176;
/** 바닥 높이(이 줄에 닿으면 떨어진 것) */
export const FLOOR_Y = 160;
/** 한 판 길이 */
export const ROUND_MS = 45_000;
/** 막판(별이 잦아지는 마지막 구간) */
export const RUSH_MS = 10_000;
/** 처음 이 시간 동안은 구름이 내려오지 않는다(손을 풀 시간) */
export const GRACE_MS = 3_000;
/** 고정 간격 한 걸음(ms) */
export const STEP_MS = 1000 / 60;
/** 한 번에 따라잡는 가장 긴 시간(탭 복귀·끊김에 판이 순간이동하지 않게) */
export const MAX_CATCHUP_MS = 100;

export const HEARTS = 3;
export const STAMP_MAX = 3;
/** 부딪힌 뒤 잠깐 무적 */
export const HURT_MS = 1200;
/** 호봉이 걸음(그림 픽셀/초) */
export const PLAYER_SPEED = 120;
/** 끌어서 움직일 때는 손가락을 조금 더 빨리 따라간다 */
export const DRAG_SPEED = 240;
/** 호봉이가 설 수 있는 가운데 x 범위 */
export const PLAYER_MIN_X = 14;
export const PLAYER_MAX_X = FIELD_W - 14;
/** 받는 자리: 호봉이 머리 높이(물건 가운데가 이 줄을 지나며 가로로 가까우면 받는다) */
export const CATCH_Y = FLOOR_Y - 30;
export const CATCH_HALF_W = 15;
/** A visible receiving zone, not a single frame/line. */
export const CATCH_BOTTOM = FLOOR_Y - 12;
/** 구름에 부딪히는 몸 상자(가운데 기준) */
export const BODY_HALF_W = 12;
export const BODY_TOP = FLOOR_Y - 36;
/** 물건 크기(아이콘 16×16) */
export const ITEM_SIZE = 16;

export type ItemKind = 'paper' | 'stamp' | 'star' | 'cloud';

export const POINTS: Readonly<Record<Exclude<ItemKind, 'cloud'>, number>> = {
  paper: 10,
  stamp: 15,
  star: 50,
};
/** 도장 쾅으로 걷어 낸 구름 하나 */
export const BLAST_POINTS = 5;
/** 끝까지 버텼을 때 남은 하트 하나 */
export const SAFE_BONUS = 30;

export interface Item {
  id: number;
  kind: ItemKind;
  /** 가운데 x, 가운데 y(그림 픽셀) */
  x: number;
  y: number;
  /** 떨어지는 속도(픽셀/초) */
  vy: number;
  /** 구름이 좌우로 흔들리는 기준 x와 위상 */
  baseX: number;
  phase: number;
}

export type GameEvent =
  | {
      type: 'catch';
      kind: Exclude<ItemKind, 'cloud'>;
      x: number;
      y: number;
      points: number;
      combo: number;
      mult: number;
    }
  | { type: 'miss'; kind: Exclude<ItemKind, 'cloud'>; x: number }
  | { type: 'hit'; x: number; y: number; hearts: number }
  | { type: 'mult'; mult: number }
  | { type: 'blast'; cleared: number; points: number }
  | { type: 'rush' }
  | { type: 'end'; reason: EndReason };

export type Phase = 'play' | 'over';
export type EndReason = 'time' | 'hearts';

export interface GameState {
  phase: Phase;
  seed: number;
  /** 흐른 시간(ms) */
  t: number;
  /** 아직 걸음으로 바꾸지 않은 시간(ms) */
  carry: number;
  x: number;
  /** 마지막으로 움직인 쪽(-1 왼쪽, 1 오른쪽). 그림이 그쪽을 본다 */
  facing: -1 | 1;
  /** 이번 걸음에 움직였는지(걷는 그림) */
  moving: boolean;
  items: Item[];
  nextId: number;
  spawnIn: number;
  score: number;
  combo: number;
  bestCombo: number;
  caught: number;
  stars: number;
  hearts: number;
  stamps: number;
  /** 남은 무적 시간(ms) */
  hurt: number;
  rush: boolean;
  /** 끝난 까닭과 칼퇴 보너스 */
  end: EndReason | null;
  bonus: number;
}

export interface Input {
  left: boolean;
  right: boolean;
  /** 끌기·누르기로 가려는 x(그림 픽셀). 없으면 null */
  target: number | null;
  /** 도장 쾅(이번 걸음에 한 번) */
  blast: boolean;
}

export const NO_INPUT: Input = Object.freeze({
  left: false,
  right: false,
  target: null,
  blast: false,
});

/** 시드 → 32비트 양수(0 이면 1) */
function normSeed(seed: number): number {
  const s = Math.floor(Math.abs(seed)) >>> 0;
  return s === 0 ? 1 : s;
}

/** mulberry32. 상태를 돌려받아 판(state.seed)에 다시 넣는다 */
export function nextRandom(seed: number): { value: number; seed: number } {
  const s = (seed + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, seed: s };
}

function rand(state: GameState): number {
  const r = nextRandom(state.seed);
  state.seed = r.seed;
  return r.value;
}

export function newGame(seed: number): GameState {
  return {
    phase: 'play',
    seed: normSeed(seed),
    t: 0,
    carry: 0,
    x: FIELD_W / 2,
    facing: 1,
    moving: false,
    items: [],
    nextId: 1,
    spawnIn: 700,
    score: 0,
    combo: 0,
    bestCombo: 0,
    caught: 0,
    stars: 0,
    hearts: HEARTS,
    stamps: 0,
    hurt: 0,
    rush: false,
    end: null,
    bonus: 0,
  };
}

/** 0(처음) → 1(끝) */
export function progress(t: number): number {
  return Math.max(0, Math.min(1, t / ROUND_MS));
}

export function timeLeft(state: Pick<GameState, 't'>): number {
  return Math.max(0, ROUND_MS - state.t);
}

/** 콤보 → 배수(5개마다 한 칸, 최대 ×4) */
export function multiplier(combo: number): number {
  return 1 + Math.min(3, Math.floor(Math.max(0, combo) / 5));
}

/** 지금 난이도: 내려오는 간격(ms)·속도(픽셀/초)·물건 비율 */
export function difficulty(t: number): {
  interval: number;
  speed: number;
  cloud: number;
  star: number;
  stamp: number;
} {
  const p = progress(t);
  const rush = t >= ROUND_MS - RUSH_MS;
  return {
    interval: Math.round(900 - 480 * p - (rush ? 60 : 0)),
    speed: 42 + 58 * p,
    cloud: t < GRACE_MS ? 0 : 0.14 + 0.24 * p,
    star: rush ? 0.12 : 0.04,
    stamp: 0.12,
  };
}

function spawn(state: GameState): void {
  const d = difficulty(state.t);
  const roll = rand(state);
  const kind: ItemKind =
    roll < d.cloud
      ? 'cloud'
      : roll < d.cloud + d.star
        ? 'star'
        : roll < d.cloud + d.star + d.stamp
          ? 'stamp'
          : 'paper';
  const margin = ITEM_SIZE / 2 + 2;
  const x = Math.round(margin + rand(state) * (FIELD_W - margin * 2));
  // 같은 줄에서 조금씩 다른 속도(별은 살짝 빠르다, 구름은 느긋하게 흔들리며 내려온다)
  const jitter = 0.85 + rand(state) * 0.3;
  const vy = d.speed * jitter * (kind === 'star' ? 1.15 : kind === 'cloud' ? 0.8 : 1);
  state.items.push({
    id: state.nextId,
    kind,
    x,
    y: -ITEM_SIZE / 2,
    vy,
    baseX: x,
    phase: rand(state) * Math.PI * 2,
  });
  state.nextId += 1;
  state.spawnIn = d.interval * (0.75 + rand(state) * 0.5);
}

function finish(state: GameState, reason: EndReason, events: GameEvent[]): void {
  state.phase = 'over';
  state.end = reason;
  state.bonus = reason === 'time' ? state.hearts * SAFE_BONUS : 0;
  state.score += state.bonus;
  state.items = [];
  events.push({ type: 'end', reason });
}

/** 한 걸음(STEP_MS). 판을 고치고 이번 걸음에 일어난 일을 돌려준다 */
export function step(state: GameState, input: Input = NO_INPUT): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.phase !== 'play') return events;
  const dt = STEP_MS / 1000;

  // 움직임
  const previousX = state.x;
  let dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let speed = PLAYER_SPEED;
  if (dir === 0 && input.target !== null) {
    const gap = input.target - state.x;
    if (Math.abs(gap) > 0.5) {
      dir = gap > 0 ? 1 : -1;
      speed = Math.min(DRAG_SPEED, Math.abs(gap) / dt);
    }
  }
  state.moving = dir !== 0;
  if (dir !== 0) {
    state.facing = dir > 0 ? 1 : -1;
    state.x = Math.max(PLAYER_MIN_X, Math.min(PLAYER_MAX_X, state.x + dir * speed * dt));
  }

  // 도장 쾅
  if (input.blast && state.stamps > 0) {
    const clouds = state.items.filter((item) => item.kind === 'cloud');
    state.stamps -= 1;
    state.items = state.items.filter((item) => item.kind !== 'cloud');
    const points = clouds.length * BLAST_POINTS;
    state.score += points;
    events.push({ type: 'blast', cleared: clouds.length, points });
  }

  // 내려오기
  state.spawnIn -= STEP_MS;
  if (state.spawnIn <= 0) spawn(state);

  const keep: Item[] = [];
  for (const item of state.items) {
    const prevY = item.y;
    item.y += item.vy * dt;
    if (item.kind === 'cloud') {
      item.x = Math.max(
        ITEM_SIZE / 2,
        Math.min(FIELD_W - ITEM_SIZE / 2, item.baseX + Math.sin(item.phase + state.t / 600) * 10),
      );
      const touching =
        Math.abs(item.x - state.x) <= BODY_HALF_W + ITEM_SIZE / 2 - 3 &&
        item.y + ITEM_SIZE / 2 - 3 >= BODY_TOP &&
        item.y - ITEM_SIZE / 2 <= FLOOR_Y;
      if (touching && state.hurt <= 0) {
        state.hearts -= 1;
        state.combo = 0;
        state.hurt = HURT_MS;
        events.push({ type: 'hit', x: item.x, y: item.y, hearts: state.hearts });
        continue;
      }
      if (item.y - ITEM_SIZE / 2 >= FLOOR_Y) continue;
      keep.push(item);
      continue;
    }
    // Swept item/receiver overlap: edges count and late entry within the visible zone counts.
    const overlapsY = item.y + ITEM_SIZE / 2 >= CATCH_Y && prevY - ITEM_SIZE / 2 <= CATCH_BOTTOM;
    const overlapsX =
      item.x + ITEM_SIZE / 2 >= Math.min(previousX, state.x) - CATCH_HALF_W &&
      item.x - ITEM_SIZE / 2 <= Math.max(previousX, state.x) + CATCH_HALF_W;
    if (overlapsY && overlapsX && item.y < FLOOR_Y) {
      const before = multiplier(state.combo);
      state.combo += 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.caught += 1;
      const mult = multiplier(state.combo);
      const points = POINTS[item.kind] * mult;
      state.score += points;
      if (item.kind === 'star') state.stars += 1;
      if (item.kind === 'stamp') state.stamps = Math.min(STAMP_MAX, state.stamps + 1);
      // A ten-catch streak restores one heart, without increasing salary or game score.
      if (state.combo % 10 === 0) state.hearts = Math.min(HEARTS, state.hearts + 1);
      events.push({
        type: 'catch',
        kind: item.kind,
        x: item.x,
        y: CATCH_Y,
        points,
        combo: state.combo,
        mult,
      });
      if (mult > before) events.push({ type: 'mult', mult });
      continue;
    }
    if (item.y >= FLOOR_Y) {
      if (item.kind !== 'star') state.combo = 0;
      events.push({ type: 'miss', kind: item.kind, x: item.x });
      continue;
    }
    keep.push(item);
  }
  state.items = keep;
  if (state.hurt > 0) state.hurt = Math.max(0, state.hurt - STEP_MS);

  state.t += STEP_MS;
  if (!state.rush && state.t >= ROUND_MS - RUSH_MS) {
    state.rush = true;
    events.push({ type: 'rush' });
  }
  if (state.hearts <= 0) finish(state, 'hearts', events);
  else if (state.t >= ROUND_MS) finish(state, 'time', events);
  return events;
}

/**
 * 흐른 시간(ms)만큼 걸음을 밟는다. 남은 자투리는 다음 번으로 넘긴다.
 * 도장 쾅은 첫 걸음에만 넣는다(한 번 누름 = 한 번 쾅).
 */
export function advance(state: GameState, input: Input, elapsedMs: number): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.phase !== 'play') return events;
  state.carry += Math.max(0, Math.min(MAX_CATCHUP_MS, elapsedMs));
  let first = true;
  while (state.carry >= STEP_MS && state.phase === 'play') {
    state.carry -= STEP_MS;
    events.push(...step(state, first ? input : { ...input, blast: false }));
    first = false;
  }
  return events;
}
