/** 인사 기록과 분리한 기기 전용 놀이 상태. */
import { nextHatchling, readHatchling, readLineage, type Hatchling } from './lineage.ts';
import { isPlayStyle, type PlayStyle } from './play-style.ts';
import {
  cleanName,
  readFamilyProfiles,
  FAMILY_MEMORY_LIMIT,
  type FamilyProfiles,
} from './family-profile.ts';
import { isValidYmd } from '../calc/date.ts';
import type { CareAction } from './life.ts';
export const PERSONALITIES = ['calm', 'lively', 'curious'] as const;
export type Personality = (typeof PERSONALITIES)[number];
export const THEMES = ['sun', 'leaf', 'star'] as const;
export type EggTheme = (typeof THEMES)[number];
export type IdleAction = 'sway' | 'hop' | 'peek';

export const NAMES: Record<EggTheme, string> = {
  sun: '햇살',
  leaf: '새잎',
  star: '별빛',
};
export const THEME_STORIES: Record<EggTheme, string> = {
  sun: '새로운 시작을 기억하는 작은 햇살.',
  leaf: '천천히 자라는 일상의 초록빛.',
  star: '조용한 밤에도 남아 있는 반짝임.',
};

export const PERSONALITY_STORIES: Record<Personality, string> = {
  calm: '느긋하게 몸을 흔들며 쉬는 걸 좋아해요.',
  lively: '신나면 폴짝폴짝 뛰어올라요.',
  curious: '주변을 살피며 새로운 것을 발견해요.',
};

export const PERSONALITY_NAMES: Record<Personality, string> = {
  calm: '차분해요',
  lively: '활발해요',
  curious: '호기심이 많아요',
};

export type KeepsakeTrait = `${EggTheme}:${Personality}`;
export const KEEPSAKE_TRAITS: readonly KeepsakeTrait[] = THEMES.flatMap((theme) =>
  PERSONALITIES.map((personality): KeepsakeTrait => `${theme}:${personality}`),
);

export interface NestState {
  personality: Personality;
  followMemory?: boolean;
  playStyle?: PlayStyle;
  autonomous: boolean;
  egg: { theme: EggTheme; stage: 0 | 1 | 2; inherited?: Personality; child?: Hatchling } | null;
  lineage?: Hatchling[];
  familyProfiles?: FamilyProfiles;
  featuredChild?: string;
  collection: EggTheme[];
  traits?: KeepsakeTrait[];
}

export const newNest = (): NestState => ({
  personality: 'calm',
  autonomous: false,
  egg: null,
  collection: [],
});

function isTheme(value: unknown): value is EggTheme {
  return THEMES.some((theme) => theme === value);
}

function isPersonality(value: unknown): value is Personality {
  return PERSONALITIES.some((personality) => personality === value);
}

export function readNest(value: unknown): NestState {
  const out = newNest();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  const raw = value as Record<string, unknown>;
  if (isPersonality(raw.personality)) out.personality = raw.personality;
  out.autonomous = raw.autonomous === true;
  if (typeof raw.followMemory === 'boolean') out.followMemory = raw.followMemory;
  if (isPlayStyle(raw.playStyle)) out.playStyle = raw.playStyle;
  if (Array.isArray(raw.collection)) {
    const collection = raw.collection;
    out.collection = THEMES.filter((theme) => collection.includes(theme));
  }
  if (Array.isArray(raw.traits)) {
    const traits = raw.traits;
    out.traits = KEEPSAKE_TRAITS.filter(
      (id) => traits.includes(id) && out.collection.some((theme) => id.startsWith(theme + ':')),
    );
  }
  if (raw.lineage !== undefined) {
    const history = readLineage(raw.lineage);
    if (history) out.lineage = history;
  }
  if (raw.familyProfiles !== undefined) {
    const profiles = readFamilyProfiles(raw.familyProfiles, out.lineage ?? []);
    if (profiles) out.familyProfiles = profiles;
  }
  if (
    typeof raw.featuredChild === 'string' &&
    out.lineage?.some((child) => child.id === raw.featuredChild)
  )
    out.featuredChild = raw.featuredChild;
  if (raw.egg && typeof raw.egg === 'object' && !Array.isArray(raw.egg)) {
    const { theme, stage, inherited, child } = raw.egg as Record<string, unknown>;
    if (isTheme(theme) && (stage === 0 || stage === 1 || stage === 2)) {
      const record = readHatchling(child, out.lineage ?? []);
      out.egg = {
        theme,
        stage,
        ...(isPersonality(inherited) ? { inherited } : {}),
        ...(record && record.theme === theme && record.inherited === inherited
          ? { child: record }
          : {}),
      };
    }
  }
  return out;
}

export type NestAction =
  | { kind: 'personality'; value: Personality }
  | { kind: 'autonomous'; value: boolean }
  | { kind: 'followMemory'; value: boolean }
  | { kind: 'playStyle'; value: PlayStyle | null }
  | { kind: 'familyName'; id: string; name: string }
  | { kind: 'familyStyle'; id: string; value: PlayStyle | null }
  | { kind: 'familyCare'; id: string; day: string; action: CareAction }
  | { kind: 'featureChild'; id: string | null }
  | { kind: 'lay'; theme: EggTheme; inherited?: Personality; id?: string; parent?: string | null }
  | { kind: 'warm' }
  | { kind: 'hatch' }
  | { kind: 'cancel' }
  | { kind: 'reset' };

/** 명시적인 입력으로만 진행한다. 반복 부화 보상이나 시간 벌칙은 없다. */
export function changeNest(
  state: NestState,
  action: NestAction,
  expectedEgg?: NestState['egg'],
): NestState {
  // 다른 탭에서 달라진 알에 화면의 옛 버튼을 적용하지 않는다.
  if (
    expectedEgg !== undefined &&
    (expectedEgg?.theme !== state.egg?.theme ||
      expectedEgg?.stage !== state.egg?.stage ||
      expectedEgg?.inherited !== state.egg?.inherited ||
      expectedEgg?.child?.id !== state.egg?.child?.id)
  ) {
    return state;
  }
  switch (action.kind) {
    case 'personality':
      return {
        ...state,
        personality: action.value,
        ...(state.followMemory ? { followMemory: false } : {}),
      };
    case 'followMemory':
      return { ...state, followMemory: action.value };
    case 'playStyle': {
      if (action.value !== null && !isPlayStyle(action.value)) return state;
      const next = { ...state };
      if (action.value === null) delete next.playStyle;
      else next.playStyle = action.value;
      return next;
    }
    case 'featureChild': {
      if (action.id !== null && !state.lineage?.some((child) => child.id === action.id))
        return state;
      const next = { ...state };
      if (action.id === null) delete next.featuredChild;
      else next.featuredChild = action.id;
      return next;
    }
    case 'familyName':
    case 'familyStyle':
    case 'familyCare': {
      if (!state.lineage?.some((child) => child.id === action.id)) return state;
      const old = state.familyProfiles?.[action.id] ?? { name: '', memories: [] };
      const profile = { ...old };
      if (action.kind === 'familyName') {
        const name = cleanName(action.name);
        if (name === null || name === old.name) return state;
        profile.name = name;
      } else if (action.kind === 'familyStyle') {
        if (action.value !== null && !isPlayStyle(action.value)) return state;
        if (action.value === null) delete profile.style;
        else profile.style = action.value;
      } else {
        if (
          !isValidYmd(action.day) ||
          !['care', 'rest', 'learn', 'play'].includes(action.action) ||
          old.memories.length >= FAMILY_MEMORY_LIMIT ||
          old.memories.some((item) => item.day === action.day)
        )
          return state;
        profile.memories = [...old.memories, { day: action.day, action: action.action }].sort(
          (a, b) => a.day.localeCompare(b.day),
        );
      }
      return { ...state, familyProfiles: { ...state.familyProfiles, [action.id]: profile } };
    }
    case 'autonomous':
      return { ...state, autonomous: action.value };
    case 'lay': {
      if (state.egg) return state;
      const child =
        action.id !== undefined && isPersonality(action.inherited)
          ? nextHatchling(
              state.lineage ?? [],
              action.id,
              action.parent ?? null,
              action.theme,
              action.inherited,
            )
          : null;
      if (action.id !== undefined && !child) return state;
      const inherited = child?.inherited ?? action.inherited;
      return {
        ...state,
        egg: {
          theme: action.theme,
          stage: 0,
          ...(isPersonality(inherited) ? { inherited } : {}),
          ...(child ? { child } : {}),
        },
      };
    }
    case 'warm':
      if (!state.egg || state.egg.stage === 2) return state;
      return { ...state, egg: { ...state.egg, stage: state.egg.stage === 0 ? 1 : 2 } };
    case 'hatch': {
      if (state.egg?.stage !== 2) return state;
      const { theme, inherited, child } = state.egg;
      if (child && !readHatchling(child, state.lineage ?? [])) return state;
      return {
        ...state,
        egg: null,
        ...(child ? { lineage: [...(state.lineage ?? []), child] } : {}),
        collection: THEMES.filter((id) => id === theme || state.collection.includes(id)),
        ...(inherited
          ? {
              traits: KEEPSAKE_TRAITS.filter(
                (id) => id === `${theme}:${inherited}` || state.traits?.includes(id),
              ),
            }
          : {}),
      };
    }
    case 'cancel':
      return { ...state, egg: null };
    case 'reset':
      return newNest();
  }
}

const WEIGHTS: Record<Personality, readonly IdleAction[]> = {
  calm: ['sway', 'sway', 'sway', 'peek', 'hop'],
  lively: ['hop', 'hop', 'hop', 'sway', 'peek'],
  curious: ['peek', 'peek', 'peek', 'sway', 'hop'],
};

export function nextIdle(
  personality: Personality,
  previous: IdleAction | null,
  random = Math.random(),
): IdleAction {
  const choices = WEIGHTS[personality].filter((action) => action !== previous);
  const value = Number.isFinite(random) ? Math.max(0, Math.min(0.999999, random)) : 0;
  return choices[Math.floor(value * choices.length)] as IdleAction;
}
