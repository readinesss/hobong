/**
 * 소리(#24)를 앱에 잇는 한 곳. 엔진(src/lib/sound/engine.ts)은 WebAudio 합성만 하고, 여기서 정한다:
 *
 * - 설정(settings.sound) → engine.configure. 기본은 효과음·배경음악 모두 꺼짐이다.
 * - 신호(cue) → 효과음(CUE_SOUNDS). 화면은 소리를 직접 부르지 않고 신호만 낸다(cues.ts). 진동(haptics.ts)과 같은 길.
 * - 배경음악: 고른 곡('auto' 면 야근 모드일 때 밤 곡, 아니면 낮 곡). 첫 입력 화면·승급 연출 중에도 같은 곡이 돈다
 *   (축하 곡은 효과음 쪽에서 잠깐 겹치며 배경음악을 줄인다).
 * - AudioContext 는 사용자가 소리를 켠 그 누름 안에서(turnOn·toggleSfx·toggleBgm) 처음 만든다.
 *   전에 켜 둔 사람은 armUnlock 이 첫 누름에서 만든다. 꺼져 있으면 아무것도 만들지 않는다.
 * - 탭이 가려지면 엔진이 멈추고(suspend), 돌아오면 이어서 낸다. 90초 동안 조용하면 쉰다.
 * - 소리는 꾸밈이다. 뜻(저장됨·오류·승급)은 늘 화면의 글로도 전한다. 아이폰 무음 스위치는 그대로 따른다.
 */
import { onCue, type Cue, type CueName } from '../fx/cues.ts';
import { engine, type SfxId, type SongId } from '../sound/engine.ts';
import type { SoundSettings } from '../store/schema.ts';

/** 신호 하나에 낼 효과음. 변형(variant)은 알 반응처럼 같은 소리를 칸마다 다른 높이로 낼 때 */
export interface CueSound {
  sfx: SfxId;
  variant?: (cue: Cue) => number;
  /** 이 시간(ms) 뒤에 축하 곡을 한 번 겹친다(승진) */
  jingleAfter?: number;
}

let eggTurn = 0;
const nextEgg = () => (eggTurn += 1);

/**
 * 신호 → 효과음. 여기에 없는 신호(부화 시작·인사·진화·색종이 등 연출의 사이 단계)는 소리를 내지 않는다 —
 * 한 사건에 소리는 한 번(대표 신호)만 난다.
 */
export const CUE_SOUNDS: Readonly<Partial<Record<CueName, CueSound>>> = {
  press: { sfx: 'tap' },
  'egg-react': { sfx: 'eggReact', variant: () => nextEgg() },
  'egg-poke': {
    sfx: 'eggReact',
    variant: (cue) => (typeof cue.detail.combo === 'number' ? cue.detail.combo : nextEgg()),
  },
  'egg-crack': { sfx: 'eggCrack' },
  'egg-ready': { sfx: 'save' },
  'egg-flinch': { sfx: 'error' },
  'egg-knock': { sfx: 'eggCrack' },
  hatch: { sfx: 'hatch' },
  'step-up': { sfx: 'stepUp' },
  unlock: { sfx: 'payday' },
  promotion: { sfx: 'promotion', jingleAfter: 2000 },
  'package-saved': { sfx: 'save' },
  'package-loaded': { sfx: 'save' },
  share: { sfx: 'notify' },
  pet: {
    sfx: 'eggReact',
    // 쓰다듬기: 이어 쓰다듬을수록 한 칸씩 오른다. 지치면 낮은 소리
    variant: (cue) => (cue.detail.tired ? 6 : typeof cue.detail.n === 'number' ? cue.detail.n : 0),
  },
  badge: { sfx: 'badge' },
  'leave-recorded': { sfx: 'leaveRecorded' },
  'card-saved': { sfx: 'cardSaved' },
  warn: { sfx: 'error' },
  // 미니게임(#55): 이어 받을수록 한 칸씩 오른다(알 콕과 같은 소리. 오르는 다섯 자리 C·D·F·G·A 를 돈다)
  'game-catch': {
    sfx: 'eggReact',
    variant: (cue) => (typeof cue.detail.combo === 'number' ? (cue.detail.combo - 1) % 5 : 0),
  },
  'game-star': { sfx: 'payday' },
  'game-hit': { sfx: 'error' },
  'game-blast': { sfx: 'eggCrack' },
  'game-end': { sfx: 'save' },
};

/** 설정 → 엔진 값(0~100 → 0~1) */
export function engineConfig(sound: SoundSettings) {
  const v = (n: number) => Math.max(0, Math.min(100, Number.isFinite(n) ? n : 0)) / 100;
  return {
    enabled: { sfx: sound.sfx, bgm: sound.bgm },
    volume: { master: v(sound.master), sfx: v(sound.sfxVolume), bgm: v(sound.bgmVolume) },
  };
}

/** 곡 고르기(설정 화면) */
export const BGM_TRACKS = [
  { id: 'auto', label: '알아서' },
  { id: 'day', label: '낮 곡' },
  { id: 'night', label: '밤 곡' },
] as const;

/** 고른 곡 → 엔진 곡. 'auto'(와 모르는 곡 id)는 야근 모드면 밤 곡 */
export function trackFor(bgmTrack: string, dark: boolean): SongId {
  if (bgmTrack === 'day') return 'dayLoop';
  if (bgmTrack === 'night') return 'nightLoop';
  return dark ? 'nightLoop' : 'dayLoop';
}

class SoundState {
  /** 컨텍스트 상태(설정 화면 안내·테스트용). 'none' = 아직 만들지 않음 */
  context = $state<AudioContextState | 'none'>('none');
  playing = $state<SongId | null>(null);
}

export const sound = new SoundState();

/** 앱이 뜰 때 한 번: 엔진 상태를 따라가고, 신호를 듣고, 켜 둔 사람은 첫 누름에서 소리를 깨운다 */
export function linkSound(): () => void {
  const offState = engine.onChange((s) => {
    sound.context = s.context;
    sound.playing = s.playing;
  });
  // 반응형일 필요가 없는 타이머 목록(화면이 읽지 않는다)
  let timers: ReturnType<typeof setTimeout>[] = [];
  const offCue = onCue((cue) => {
    const entry = CUE_SOUNDS[cue.name];
    if (!entry) return;
    engine.playSfx(entry.sfx, entry.variant ? { variant: entry.variant(cue) } : {});
    if (entry.jingleAfter !== undefined) {
      const timer = setTimeout(() => {
        timers = timers.filter((t) => t !== timer);
        engine.playJingle('celebrate');
      }, entry.jingleAfter);
      timers.push(timer);
    }
  });
  const disarm = engine.armUnlock();
  return () => {
    offState();
    offCue();
    disarm();
    for (const timer of timers) clearTimeout(timer);
    timers = [];
  };
}

/** 저장된 설정·곡을 엔진에 넣는다(App 의 $effect). 소리를 내지는 않는다 — 켜진 뒤 init 된 경우에만 울린다 */
export function syncSound(settings: SoundSettings | null, dark: boolean): void {
  if (!settings) {
    engine.configure({ enabled: { sfx: false, bgm: false } });
    engine.setBgm(null);
    return;
  }
  engine.configure(engineConfig(settings));
  engine.setBgm(trackFor(settings.bgmTrack, dark));
}

/**
 * 소리를 켜는 누름 안에서 부른다(설정 저장은 부르는 쪽이 한다). 엔진을 먼저 켜고 컨텍스트를 그 자리에서 만든다
 * — 브라우저는 사용자 누름 안에서 만든 컨텍스트만 소리를 내게 한다.
 */
export function wakeSound(next: SoundSettings, dark: boolean): void {
  engine.configure(engineConfig(next));
  engine.setBgm(trackFor(next.bgmTrack, dark));
  if (next.sfx || next.bgm) void engine.init();
  if (next.sfx) engine.playSfx('toggleOn');
}

/** 효과음을 끄는 누름: 끄는 소리를 끝까지 들려준 뒤(엔진이 잠깐 열어 둔다) 끈다 */
export function hushSound(next: SoundSettings): void {
  engine.playSfx('toggleOff');
  engine.configure(engineConfig(next));
}

/** 테스트·probe 용: 엔진 상태 */
export function soundEngineState() {
  return engine.state;
}
