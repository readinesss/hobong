/**
 * 이 기기에서만 기억하는 편의 값(localStorage 'hobong.prefs'). 사용자 데이터(hobong.data)와 따로 둔다:
 * 임용정보 패키지에 담기지 않고, 다른 기기로 옮겨 가지 않으며, 입력값은 하나도 들어가지 않는다.
 *
 * - onboardMode: 첫 입력을 어떤 방식으로 했는지('talk' 하나씩 묻기 / 'form' 한 번에 쓰기). 다음에 같은 방식으로 연다.
 * - packageGuide: 임용정보 패키지 안내 창의 상태.
 *   'pending' 첫 입력을 마쳐 안내를 보일 차례 / 'later' '나중에'를 눌렀다(다시 묻지 않는다) / 'done' 받았다.
 *   값이 없으면(예전부터 쓰던 사람·패키지로 이어한 사람) 안내 창을 띄우지 않는다.
 * - turnAuto: 호봉이 돌려 보기(#22)에서 자동 회전을 켜 두었는지. 값이 없으면 켠다(움직임 줄이기에서는 늘 끈다).
 * - soundMemo: 머리줄 소리 단추(#24)로 소리를 껐을 때, 그 전에 켜 두었던 것(효과음·배경음악). 다시 누르면 그대로 켠다.
 *   값이 없으면 둘 다 켠다. 소리 설정 자체(켬·끔·음량)는 사용자 데이터 settings.sound 에 있다.
 * - leavePace: 연가 화면 '남은 연가 쓰기 페이스'(#57)에서 고른 페이스. 값이 없으면 '주 1일'.
 * - gameBest: 쉬어 가기 미니게임(#55)의 이 기기 최고 점수(0 이상 정수, 점). 돈·봉급과 관계없는 놀이 점수라
 *   사용자 데이터·패키지에 넣지 않는다. 너무 큰 값·소수·음수는 버린다.
 *
 * 저장소를 쓸 수 없으면(사생활 보호 창·정책) 이 탭의 메모리에만 둔다. 쓰기에 실패한 변경은 이 탭에 보존하며, 저장 상태를 알리고 다시 시도할 수 있다.
 */
import {
  changeNest,
  newNest,
  readNest,
  type NestAction,
  type NestState,
} from '../character/nest.ts';

export const PREFS_KEY = 'hobong.prefs';

export type OnboardMode = 'talk' | 'form';
export type PackageGuide = 'pending' | 'later' | 'done';
/** 연가 소진 페이스(calc/leave-pace.ts 의 LeavePace 와 같은 값) */
export type LeavePacePref = 'week1' | 'week2' | 'month2';

export type StartTab = 'home' | 'leave' | 'badges' | 'card' | 'settings' | 'world';

export interface Prefs {
  startTab?: StartTab;
  tabOrder?: StartTab[];
  tutorial?: 'pending' | 'skipped' | 'done';
  onboardMode?: OnboardMode;
  packageGuide?: PackageGuide;
  turnAuto?: boolean;
  soundMemo?: { sfx: boolean; bgm: boolean };
  leavePace?: LeavePacePref;
  gameBest?: number;
  nest?: NestState;
}

/** 미니게임 최고 점수로 받아 줄 가장 큰 값(한 판 45초로는 닿을 수 없는 넉넉한 값) */
export const GAME_BEST_MAX = 999_999;

const MODES: readonly string[] = ['talk', 'form'];
const GUIDES: readonly string[] = ['pending', 'later', 'done'];
const PACES: readonly string[] = ['week1', 'week2', 'month2'];

/** 저장된 글자를 읽어 아는 값만 남긴다(모르는 값·형식은 버린다) */
export function parsePrefs(raw: string | null): Prefs {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const dict = value as Record<string, unknown>;
    const out: Prefs = {};
    if (dict.tutorial === 'pending' || dict.tutorial === 'skipped' || dict.tutorial === 'done')
      out.tutorial = dict.tutorial;
    if (
      typeof dict.startTab === 'string' &&
      ['home', 'leave', 'badges', 'card', 'settings', 'world'].includes(dict.startTab)
    )
      out.startTab = dict.startTab as StartTab;
    const order = dict.tabOrder;
    if (
      Array.isArray(order) &&
      order.length === 6 &&
      order.every(
        (id, index) =>
          order.indexOf(id) === index &&
          ['home', 'leave', 'world', 'badges', 'card', 'settings'].includes(id),
      )
    )
      out.tabOrder = order as StartTab[];
    if (typeof dict.onboardMode === 'string' && MODES.includes(dict.onboardMode))
      out.onboardMode = dict.onboardMode as OnboardMode;
    if (typeof dict.packageGuide === 'string' && GUIDES.includes(dict.packageGuide))
      out.packageGuide = dict.packageGuide as PackageGuide;
    if (typeof dict.turnAuto === 'boolean') out.turnAuto = dict.turnAuto;
    if (typeof dict.leavePace === 'string' && PACES.includes(dict.leavePace))
      out.leavePace = dict.leavePace as LeavePacePref;
    const memo = dict.soundMemo as Record<string, unknown> | null | undefined;
    if (
      memo &&
      typeof memo === 'object' &&
      typeof memo.sfx === 'boolean' &&
      typeof memo.bgm === 'boolean' &&
      (memo.sfx || memo.bgm)
    )
      out.soundMemo = { sfx: memo.sfx, bgm: memo.bgm };
    if (
      typeof dict.gameBest === 'number' &&
      Number.isInteger(dict.gameBest) &&
      dict.gameBest > 0 &&
      dict.gameBest <= GAME_BEST_MAX
    )
      out.gameBest = dict.gameBest;
    if (dict.nest !== undefined) out.nest = readNest(dict.nest);
    return out;
  } catch {
    return {};
  }
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** 저장된 값을 읽는다(읽지 못하면 null — 저장소가 없거나 막혔다) */
function readStored(): Prefs | null {
  try {
    const store = storage();
    return store ? parsePrefs(store.getItem(PREFS_KEY)) : null;
  } catch {
    return null;
  }
}

class PrefsStore {
  /** 앱이 뜰 때 한 번 읽어 둔다(화면이 그리는 도중에 읽어 상태를 바꾸지 않게) */
  value = $state<Prefs>(readStored() ?? {});

  saveState = $state<'saved' | 'unsaved' | 'conflict'>('saved');
  #pending = new Map<keyof Prefs, { base: string | undefined; value: string | undefined }>();

  constructor() {
    // 다른 탭(또는 다른 hobong.html)이 바꾸면 따라간다(이벤트가 오지 않는 브라우저는 쓰기 직전에 다시 읽는다)
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    window.addEventListener('storage', (event) => {
      if (event.key === PREFS_KEY || event.key === null) this.value = this.#fresh();
    });
  }

  /**
   * 쓰기 직전의 값: 저장소를 다시 읽는다. 이 탭이 연 뒤 다른 탭이 바꾼 것(예: 그 탭에서 패키지를 받아 'done')을
   * 이 탭의 옛 값으로 덮지 않게(부록 J13). 저장소를 읽지 못하면 이 탭의 메모리 값.
   */
  #fresh(): Prefs {
    const fresh = readStored();
    if (!fresh) return this.value;
    return this.#overlay(fresh);
  }

  #overlay(fresh: Prefs): Prefs {
    const next = { ...fresh };
    for (const [key, change] of this.#pending) {
      if (change.value === undefined) delete next[key];
      else Object.assign(next, { [key]: JSON.parse(change.value) });
    }
    return next;
  }

  #stage(before: Prefs, next: Prefs): void {
    for (const key of Object.keys({ ...before, ...next }) as (keyof Prefs)[]) {
      const base = JSON.stringify(before[key]);
      const value = JSON.stringify(next[key]);
      if (base === value) continue;
      const previous = this.#pending.get(key);
      const original = previous ? previous.base : base;
      if (original === value) this.#pending.delete(key);
      else this.#pending.set(key, { base: original, value });
    }
    this.value = next;
    this.retrySave();
  }

  get onboardMode(): OnboardMode | undefined {
    return this.value.onboardMode;
  }

  get packageGuide(): PackageGuide | undefined {
    return this.value.packageGuide;
  }

  get turnAuto(): boolean | undefined {
    return this.value.turnAuto;
  }

  get soundMemo(): { sfx: boolean; bgm: boolean } | undefined {
    return this.value.soundMemo;
  }

  get leavePace(): LeavePacePref | undefined {
    return this.value.leavePace;
  }

  get gameBest(): number {
    return this.value.gameBest ?? 0;
  }

  /** 미니게임 점수를 견줘 최고 기록이면 남긴다. 새 기록이면 true(저장소가 막혀도 이 탭에서는 기억한다) */
  recordGame(score: number): boolean {
    const best = this.#fresh().gameBest ?? 0;
    const next = Math.min(GAME_BEST_MAX, Math.max(0, Math.floor(score)));
    if (next <= best) {
      if (best !== this.value.gameBest) this.value = { ...this.value, gameBest: best };
      return false;
    }
    this.set({ gameBest: next });
    return true;
  }

  changeNest(
    action: NestAction,
    expectedEgg?: NestState['egg'],
  ): { nest: NestState; applied: boolean } {
    const fresh = this.#fresh();
    const before = fresh.nest ?? newNest();
    const nest = changeNest(before, action, expectedEgg);
    const applied = nest !== before;
    if (applied) this.#stage(fresh, { ...fresh, nest });
    else this.value = fresh;
    return { nest, applied };
  }

  transferSnapshot(): Pick<Prefs, 'nest' | 'gameBest'> {
    const fresh = this.#fresh();
    return JSON.parse(JSON.stringify({ nest: fresh.nest, gameBest: fresh.gameBest }));
  }

  applyTransfer(
    expected: Pick<Prefs, 'nest' | 'gameBest'>,
    patch: Pick<Prefs, 'nest' | 'gameBest'>,
  ): boolean {
    const fresh = this.#fresh();
    if (
      JSON.stringify(fresh.nest) !== JSON.stringify(expected.nest) ||
      fresh.gameBest !== expected.gameBest
    ) {
      return false;
    }
    this.#stage(fresh, { ...fresh, ...patch });
    return true;
  }

  set(patch: Prefs): void {
    const fresh = this.#fresh();
    this.#stage(fresh, { ...fresh, ...patch });
  }

  /**
   * 데이터를 모두 지울 때: 패키지 안내 상태는 처음으로, 고른 입력 방식·자동 회전·소리 단추 기억·연가 페이스·
   * 미니게임 최고 점수는 기기 편의라 남긴다
   */
  resetForNewStart(): void {
    const fresh = this.#fresh();
    const { onboardMode, turnAuto, soundMemo, leavePace, gameBest, startTab, tabOrder } = fresh;
    this.#stage(fresh, {
      ...(onboardMode ? { onboardMode } : {}),
      ...(startTab ? { startTab } : {}),
      ...(tabOrder ? { tabOrder } : {}),
      ...(turnAuto !== undefined ? { turnAuto } : {}),
      ...(soundMemo ? { soundMemo } : {}),
      ...(leavePace ? { leavePace } : {}),
      ...(gameBest ? { gameBest } : {}),
    });
  }

  retrySave(): void {
    if (this.#pending.size === 0) {
      this.value = readStored() ?? this.value;
      this.saveState = 'saved';
      return;
    }
    const fresh = readStored();
    const store = storage();
    if (!fresh || !store) {
      this.saveState = 'unsaved';
      return;
    }
    // 다른 탭의 서로 다른 항목은 합치되, 같은 항목의 변경은 자동으로 덮지 않는다.
    for (const [key, change] of this.#pending) {
      const current = JSON.stringify(fresh[key]);
      if (current !== change.base && current !== change.value) {
        this.value = this.#overlay(fresh);
        this.saveState = 'conflict';
        return;
      }
    }
    const next = this.#overlay(fresh);
    try {
      if (Object.keys(next).length === 0) store.removeItem(PREFS_KEY);
      else store.setItem(PREFS_KEY, JSON.stringify(next));
      this.#pending.clear();
      this.value = next;
      this.saveState = 'saved';
    } catch {
      this.value = next;
      this.saveState = 'unsaved';
    }
  }
}

export const prefs = new PrefsStore();
