/**
 * 호봉 사운드 엔진 — WebAudio 합성만 쓴다(오디오 파일·외부 요청 없음).
 *
 * 쓰는 법(앱):
 *   import * as sound from './sound.ts';
 *   sound.configure({ enabled: { sfx: true, bgm: false }, volume: { master: 0.8, sfx: 0.8, bgm: 0.5 } });
 *   button.onclick = () => { sound.init(); sound.playSfx('tap'); };   // 첫 소리는 반드시 사용자 조작 안에서
 *   sound.setBgm('dayLoop');      // 바라는 배경음악만 알려 둔다. 켜져 있고 init 된 뒤에만 실제로 울린다.
 *   sound.playJingle('celebrate'); // 배경음악을 잠깐 줄이고 축하 곡을 한 번 틀었다 되돌린다.
 *
 * 원칙
 * - 기본은 모두 꺼짐. AudioContext 는 init() 안에서만 만든다(자동 재생 정책).
 * - 탭이 가려지면 컨텍스트를 멈추고(suspend) 돌아오면 그 자리에서 이어서 낸다.
 * - 모든 소리는 마스터 → 고음 셸프 → 컴프레서(리미터 역할)를 지난다. 클리핑·갑작스러운 큰 소리를 막는다.
 * - iOS 는 navigator.audioSession.type = 'ambient' 로 무음 스위치를 그대로 따른다(<audio> 잠금 해제 꼼수 안 씀).
 * - 같은 합성 함수로 OfflineAudioContext 렌더도 한다(renderOffline) → 분석·테스트가 실제 소리를 잰다.
 */
import { SFX } from './sfx.ts';
import { SONGS } from './music.ts';

// ───────────────────────────── 타입 ─────────────────────────────

export type Wave = 'square' | 'pulse25' | 'pulse12' | 'triangle' | 'sine' | 'noise';

/** 효과음의 한 음(또는 노이즈 조각). 시간 단위는 초. */
export interface Tone {
  /** 시작 시각(초) */
  at: number;
  /** 누르고 있는 길이(초). 그 뒤 release 동안 사라진다 */
  dur: number;
  wave: Wave;
  /** 음 이름('C5', 'F#4') 또는 Hz. 노이즈는 생략 가능 */
  note?: string | number;
  /** 미끄러질 목표 음(이름 또는 Hz) */
  to?: string | number;
  /** 미끄러지는 시간(초). 기본 dur */
  slide?: number;
  /** 최고 음량 0..1 */
  vol: number;
  attack?: number;
  /** sustain 까지 떨어지는 시간 상수(초) */
  decay?: number;
  /** 0..1, 기본 1 */
  sustain?: number;
  release?: number;
  /** 저역 통과 차단 주파수(Hz). 사각파 기본 2800, 삼각파 4500 */
  lp?: number;
  /** 대역 통과(노이즈 색) 중심 주파수 */
  bp?: number;
  q?: number;
  /** 비브라토 {rate Hz, depth cent, delay 초} */
  vib?: { rate: number; depth: number; delay?: number };
  /** 같은 음을 살짝 어긋난 두 번째 오실레이터(센트) — 합창 느낌 */
  detune?: number;
  pan?: number;
}

export interface SfxDef {
  desc: string;
  /** 체감 음량 보정(analyze.mjs 로 맞춘 값) */
  gain: number;
  tones: Tone[];
  /** 짧은 메아리(리버브 흉내) 보내기 양 0..1 */
  echo?: number;
  /** 같은 효과음 연타 최소 간격(초) */
  minGap?: number;
  /** variant 번호 → 반음 이동. eggReact 처럼 칸마다 음높이를 바꿀 때 */
  variants?: number[];
  /**
   * 연타 줄이기: 같은 효과음이 window 초 안에 다시 나면 한 번마다 stepDb 씩 작게(최대 maxDb).
   * 알을 마구 두드려도 사무실에서 거슬리지 않게.
   */
  streak?: { window: number; stepDb: number; maxDb: number };
}

export interface Instrument {
  wave: Wave;
  vol: number;
  attack?: number;
  decay?: number;
  sustain?: number;
  release?: number;
  lp?: number;
  q?: number;
  /** 옥타브 이동(반음 단위) */
  shift?: number;
  vib?: { rate: number; depth: number; delay?: number };
  detune?: number;
  pan?: number;
  /** 메아리 보내기 0..1 */
  echo?: number;
  /** 음 길이 비율(스타카토 < 1) */
  gate?: number;
}

export interface DrumPattern {
  /** 16칸 문자열: x 보통, o 약하게, . 없음 */
  k?: string;
  s?: string;
  h?: string;
  /** 낮은 나무 블록 '톡'(야근 곡). 시계 틱처럼 들리지 않게 낮고 짧고 작다 */
  w?: string;
}

export interface Section {
  /** 마디마다 화음. 'Em7 A7' 처럼 공백으로 나누면 마디를 똑같이 쪼갠다 */
  chords: string[];
  /** 마디마다 선율. 칸 수는 자유(8 = 8분음, 12 = 셋잇단 8분, 16 = 16분). 음이름 · '-' 이음 · '.' 쉼 */
  lead?: string[];
  /** 마디마다 드럼 패턴 이름. 생략하거나 '*' 이면 FormPart.drums → 곡의 defaultDrums */
  drums?: string[];
  /** 이 구간만 다른 반주·베이스·분산화음 패턴(끝맺음 등) */
  comp?: string;
  bass?: string;
  arp?: string;
}

export interface FormPart {
  section: string;
  /** 이 번 차례에 울릴 트랙 */
  play: Array<'lead' | 'comp' | 'bass' | 'arp' | 'pad' | 'drums'>;
  /** 선율 악기 바꾸기(instruments 의 키) */
  leadInst?: string;
  /** 이 차례의 기본 드럼 패턴 */
  drums?: string;
}

export interface Song {
  title: string;
  /** 짧은 설명: 조성·화성·구조 */
  notes: string;
  bpm: number;
  /** 0 = 곧게, 0.1 = 가벼운 셔플(뒷박 8분음을 박의 0.1 만큼 늦춤) */
  swing: number;
  loop: boolean;
  /** 곡 전체 음량 보정 */
  gain: number;
  /** 마지막 마디 길이(박). 반복 안 하는 곡의 끝맺음용 */
  lastBarBeats?: number;
  instruments: Record<string, Instrument>;
  /** 8칸(또는 아무 칸 수) 리듬 패턴. 반주 */
  comp?: string;
  /** 베이스 패턴: R 근음, 5 5도, 3 3도, 7 7도, 8 옥타브, A 다음 근음으로 반음 접근, - 이음, . 쉼 */
  bass?: string;
  /** 분산화음 패턴: 1..4 = 보이싱 아래부터, 5.. = 한 옥타브 위 */
  arp?: string;
  drums: Record<string, DrumPattern>;
  defaultDrums: string;
  sections: Record<string, Section>;
  form: FormPart[];
  echo?: { beats: number; feedback: number; mix: number; lp: number };
}

export type SfxId = keyof typeof SFX;
export type SongId = keyof typeof SONGS;

export interface Volumes {
  master: number;
  sfx: number;
  bgm: number;
}
export interface Enabled {
  sfx: boolean;
  bgm: boolean;
}
export interface SoundConfig {
  enabled: Enabled;
  volume: Volumes;
}

export const DEFAULT_CONFIG: SoundConfig = {
  enabled: { sfx: false, bgm: false },
  volume: { master: 0.8, sfx: 0.8, bgm: 0.5 },
};

/**
 * 설정 복사. structuredClone 은 쓰지 않는다 — 앱 대상(chrome88·safari14·firefox78)에 없어서
 * 모듈을 불러오는 순간 앱 전체가 멈춘다(빌드는 문법만 낮추고 API 는 채워 주지 않는다).
 */
export function cloneConfig(c: SoundConfig): SoundConfig {
  return { enabled: { ...c.enabled }, volume: { ...c.volume } };
}

// ───────────────────────────── 음악 이론 도우미 ─────────────────────────────

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 'C#5' → 73 (MIDI). 숫자(Hz)는 그대로 둔다 */
export function noteToMidi(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`음 이름을 읽을 수 없습니다: ${name}`);
  const base = PC[m[1] as string] as number;
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return base + acc + (Number(m[3]) + 1) * 12;
}

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function toHz(v: string | number, shift = 0): number {
  return typeof v === 'number' ? v * 2 ** (shift / 12) : midiToHz(noteToMidi(v) + shift);
}

function pcOf(name: string): number {
  const m = /^([A-G])(#|b)?$/.exec(name);
  if (!m) throw new Error(`음 이름을 읽을 수 없습니다: ${name}`);
  return ((PC[m[1] as string] as number) + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
}

const QUALITIES: Array<[string, number[]]> = [
  ['maj9', [0, 4, 7, 11, 14]],
  ['maj7', [0, 4, 7, 11]],
  ['m7b5', [0, 3, 6, 10]],
  ['7sus4', [0, 5, 7, 10]],
  ['m9', [0, 3, 7, 10, 14]],
  ['m7', [0, 3, 7, 10]],
  ['m6', [0, 3, 7, 9]],
  ['add9', [0, 4, 7, 14]],
  ['sus4', [0, 5, 7]],
  ['sus2', [0, 2, 7]],
  ['dim', [0, 3, 6]],
  ['aug', [0, 4, 8]],
  ['69', [0, 4, 7, 9, 14]],
  ['9', [0, 4, 7, 10, 14]],
  ['7', [0, 4, 7, 10]],
  ['6', [0, 4, 7, 9]],
  ['m', [0, 3, 7]],
  ['', [0, 4, 7]],
];

export interface ChordInfo {
  symbol: string;
  root: number; // pitch class
  bass: number; // pitch class (slash 화음이면 다름)
  intervals: number[];
  /** 화음 구성음 pitch class */
  tones: number[];
}

export function parseChord(symbol: string): ChordInfo {
  const m = /^([A-G](?:#|b)?)([^/]*)(?:\/([A-G](?:#|b)?))?$/.exec(symbol);
  if (!m) throw new Error(`화음을 읽을 수 없습니다: ${symbol}`);
  const root = pcOf(m[1] as string);
  const q = QUALITIES.find(([name]) => name === m[2]);
  if (!q) throw new Error(`모르는 화음 종류: ${symbol}`);
  const intervals = q[1];
  return {
    symbol,
    root,
    bass: m[3] ? pcOf(m[3]) : root,
    intervals,
    tones: intervals.map((i) => (root + i) % 12),
  };
}

/** 근음을 뺀(4음 이상이면) 닫힌 보이싱을 이전 보이싱에 가깝게 고른다 */
function voiceChord(ch: ChordInfo, prev: number[] | null, low = 53, high = 74): number[] {
  let pcs = ch.intervals.length >= 4 ? ch.intervals.slice(1) : ch.intervals.slice();
  if (pcs.length > 4) pcs = pcs.slice(0, 4);
  const set = pcs.map((i) => (ch.root + i) % 12);
  const cands: number[][] = [];
  for (let inv = 0; inv < set.length; inv++) {
    const order = [...set.slice(inv), ...set.slice(0, inv)];
    for (let base = low; base < low + 12; base++) {
      if (base % 12 !== order[0]) continue;
      const v = [base];
      for (let i = 1; i < order.length; i++) {
        let n = (v[i - 1] as number) + 1;
        while (n % 12 !== order[i]) n++;
        v.push(n);
      }
      if ((v[v.length - 1] as number) <= high) cands.push(v);
    }
  }
  if (cands.length === 0) throw new Error(`보이싱 실패: ${ch.symbol}`);
  const center = (low + high) / 2;
  let best = cands[0] as number[];
  let bestCost = Infinity;
  for (const c of cands) {
    const mean = c.reduce((a, b) => a + b, 0) / c.length;
    let cost: number;
    if (prev && prev.length === c.length)
      cost = c.reduce((a, n, i) => a + Math.abs(n - (prev[i] as number)), 0);
    else if (prev) cost = Math.abs(mean - prev.reduce((a, b) => a + b, 0) / prev.length) * c.length;
    else cost = Math.abs(mean - center);
    cost += Math.abs(mean - center) * 0.15; // 너무 멀리 떠내려가지 않게
    if (cost < bestCost) {
      bestCost = cost;
      best = c;
    }
  }
  return best;
}

function bassNote(pc: number, low = 40): number {
  let n = low;
  while (n % 12 !== pc) n++;
  return n;
}

// ───────────────────────────── 곡 컴파일 ─────────────────────────────

export interface NoteEvent {
  /** 곡 시작부터 초 */
  t: number;
  dur: number;
  inst: string;
  /** MIDI 음. 드럼은 0 */
  midi: number;
  vel: number;
  drum?: 'k' | 's' | 'h' | 'w';
}

export interface CompiledSong {
  id: string;
  events: NoteEvent[];
  bars: number;
  beats: number;
  seconds: number;
  /** 마디별 화음(이론 점검용) */
  chordTimeline: Array<{ bar: number; beat: number; beats: number; chord: ChordInfo }>;
  /** 선율 음(이론 점검용) */
  melody: Array<{ bar: number; beat: number; beats: number; midi: number; part: number }>;
}

function swingBeat(pos: number, swing: number): number {
  if (swing <= 0) return pos;
  const beat = Math.floor(pos + 1e-9);
  const f = pos - beat;
  const mid = 0.5 + swing;
  const g = f < 0.5 ? (f / 0.5) * mid : mid + ((f - 0.5) / 0.5) * (1 - mid);
  return beat + g;
}

function tokens(s: string): string[] {
  return s.trim().split(/\s+/).filter(Boolean);
}

/** '-' 이음과 '.' 쉼을 풀어 [시작 칸, 칸 수, 토큰] 목록으로 */
function runs(toks: string[]): Array<{ i: number; n: number; tok: string }> {
  const out: Array<{ i: number; n: number; tok: string }> = [];
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i] as string;
    if (tok === '-' || tok === '.') continue;
    let n = 1;
    while (toks[i + n] === '-') n++;
    out.push({ i, n, tok });
  }
  return out;
}

export function compileSong(id: string, song: Song): CompiledSong {
  const spb = 60 / song.bpm;
  const events: NoteEvent[] = [];
  const chordTimeline: CompiledSong['chordTimeline'] = [];
  const melody: CompiledSong['melody'] = [];
  let bar = 0;
  let prevVoicing: number[] | null = null;
  const totalBars = song.form.reduce(
    (a, p) => a + (song.sections[p.section]?.chords.length ?? 0),
    0,
  );
  let partIndex = 0;

  // 다음 화음의 근음(베이스 접근음 계산용)을 알 수 있도록 먼저 전체 화음 줄을 만든다.
  const allChords: Array<{ bar: number; beat: number; beats: number; chord: ChordInfo }> = [];
  {
    let b = 0;
    for (const part of song.form) {
      const sec = song.sections[part.section];
      if (!sec) throw new Error(`${id}: 없는 구간 ${part.section}`);
      for (const cs of sec.chords) {
        const barBeats = b === totalBars - 1 && song.lastBarBeats ? song.lastBarBeats : 4;
        const list = tokens(cs);
        list.forEach((sym, k) => {
          allChords.push({
            bar: b,
            beat: (k * barBeats) / list.length,
            beats: barBeats / list.length,
            chord: parseChord(sym),
          });
        });
        b++;
      }
    }
  }
  const chordAt = (barN: number, beat: number) => {
    let found = allChords[0];
    for (const c of allChords) {
      if (c.bar < barN || (c.bar === barN && c.beat <= beat + 1e-9)) found = c;
      else break;
    }
    return found as (typeof allChords)[number];
  };
  const nextChordAfter = (barN: number, beat: number) => {
    for (const c of allChords)
      if (c.bar > barN || (c.bar === barN && c.beat > beat + 1e-9)) return c;
    return allChords[0] as (typeof allChords)[number]; // 반복 이음매: 첫 화음으로
  };

  const voicings = new Map<(typeof allChords)[number], number[]>();
  for (const c of allChords) {
    prevVoicing = voiceChord(c.chord, prevVoicing);
    voicings.set(c, prevVoicing);
  }
  chordTimeline.push(...allChords);

  let beatCursor = 0;
  for (const part of song.form) {
    const sec = song.sections[part.section] as Section;
    const play = new Set(part.play);
    const leadInst = part.leadInst ?? 'lead';
    sec.chords.forEach((_, barInSec) => {
      const barBeats = bar === totalBars - 1 && song.lastBarBeats ? song.lastBarBeats : 4;
      const at = (beatInBar: number) => (beatCursor + swingBeat(beatInBar, song.swing)) * spb;
      const len = (b0: number, b1: number) => at(b1) - at(b0);

      // 선율
      const leadLine = sec.lead?.[barInSec];
      if (play.has('lead') && leadLine) {
        const toks = tokens(leadLine);
        const step = 4 / toks.length;
        for (const r of runs(toks)) {
          if (r.i * step >= barBeats) continue;
          const b0 = r.i * step;
          const b1 = Math.min(barBeats, (r.i + r.n) * step);
          const midi = noteToMidi(r.tok);
          events.push({ t: at(b0), dur: len(b0, b1), inst: leadInst, midi, vel: 1 });
          melody.push({ bar, beat: b0, beats: b1 - b0, midi, part: partIndex });
        }
      }

      // 반주(화음 덩어리)
      const compPat = sec.comp ?? song.comp;
      if (play.has('comp') && compPat) {
        const toks = tokens(compPat);
        const step = 4 / toks.length;
        for (const r of runs(toks)) {
          const b0 = r.i * step;
          if (b0 >= barBeats) continue;
          const b1 = Math.min(barBeats, (r.i + r.n) * step);
          const c = chordAt(bar, b0);
          const vel = r.tok === 'x' ? 0.7 : 1;
          for (const n of voicings.get(c) as number[])
            events.push({ t: at(b0), dur: len(b0, b1), inst: 'comp', midi: n, vel });
        }
      }

      // 패드(화음마다 길게)
      if (play.has('pad')) {
        for (const c of allChords.filter((x) => x.bar === bar)) {
          const b1 = c.beat + c.beats;
          for (const n of voicings.get(c) as number[])
            events.push({ t: at(c.beat), dur: len(c.beat, b1), inst: 'pad', midi: n, vel: 1 });
        }
      }

      // 분산화음
      const arpPat = sec.arp ?? song.arp;
      if (play.has('arp') && arpPat) {
        const toks = tokens(arpPat);
        const step = 4 / toks.length;
        for (const r of runs(toks)) {
          const b0 = r.i * step;
          if (b0 >= barBeats) continue;
          const b1 = Math.min(barBeats, (r.i + r.n) * step);
          const c = chordAt(bar, b0);
          const v = voicings.get(c) as number[];
          const k = Number(r.tok) - 1;
          const n = (v[k % v.length] as number) + 12 * Math.floor(k / v.length);
          events.push({ t: at(b0), dur: len(b0, b1), inst: 'arp', midi: n, vel: 1 });
        }
      }

      // 베이스
      const bassPat = sec.bass ?? song.bass;
      if (play.has('bass') && bassPat) {
        const toks = tokens(bassPat);
        const step = 4 / toks.length;
        for (const r of runs(toks)) {
          const b0 = r.i * step;
          if (b0 >= barBeats) continue;
          const b1 = Math.min(barBeats, (r.i + r.n) * step);
          const c = chordAt(bar, b0);
          const root = bassNote(c.chord.bass);
          let midi: number;
          switch (r.tok) {
            case 'R':
              midi = root;
              break;
            case '5':
              midi = bassNote((c.chord.root + 7) % 12, root);
              break;
            case '3':
              midi = bassNote(c.chord.tones[1] as number, root);
              break;
            case '7':
              midi = bassNote(c.chord.tones[3] ?? (c.chord.root + 10) % 12, root);
              break;
            case '8':
              midi = root + 12;
              break;
            case 'A': {
              const nx = bassNote(nextChordAfter(bar, b0).chord.bass);
              midi = nx - 1 >= 40 ? nx - 1 : nx + 1;
              break;
            }
            default:
              throw new Error(`${id}: 모르는 베이스 토큰 ${r.tok}`);
          }
          events.push({ t: at(b0), dur: len(b0, b1), inst: 'bass', midi, vel: 1 });
        }
      }

      // 드럼
      if (play.has('drums')) {
        let name = sec.drums?.[barInSec];
        if (!name || name === '*') name = part.drums ?? song.defaultDrums;
        const pat = song.drums[name];
        if (!pat) throw new Error(`${id}: 없는 드럼 패턴 ${name}`);
        for (const key of ['k', 's', 'h', 'w'] as const) {
          const line = pat[key];
          if (!line) continue;
          const step = 4 / line.length;
          for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === '.' || i * step >= barBeats) continue;
            events.push({
              t: at(i * step),
              dur: 0.1,
              inst: 'drums',
              midi: 0,
              vel: ch === 'o' ? 0.55 : 1,
              drum: key,
            });
          }
        }
      }

      beatCursor += barBeats;
      bar++;
    });
    partIndex++;
  }
  events.sort((a, b) => a.t - b.t);
  return {
    id,
    events,
    bars: bar,
    beats: beatCursor,
    seconds: beatCursor * spb,
    chordTimeline,
    melody,
  };
}

// ───────────────────────────── 합성 ─────────────────────────────

interface Kit {
  ctx: BaseAudioContext;
  noise: AudioBuffer;
  waves: Map<Wave, PeriodicWave>;
}

const kits = new WeakMap<BaseAudioContext, Kit>();

function kitFor(ctx: BaseAudioContext): Kit {
  let k = kits.get(ctx);
  if (k) return k;
  // 결정적 노이즈(분석이 매번 같은 값을 내도록)
  const len = ctx.sampleRate;
  const noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noise.getChannelData(0);
  let s = 0x9e3779b9;
  for (let i = 0; i < len; i++) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    d[i] = ((s >>> 0) / 4294967296) * 2 - 1;
  }
  const waves = new Map<Wave, PeriodicWave>();
  for (const [w, duty] of [
    ['square', 0.5],
    ['pulse25', 0.25],
    ['pulse12', 0.125],
  ] as const) {
    const N = 48;
    const re = new Float32Array(N);
    const im = new Float32Array(N);
    for (let n = 1; n < N; n++) {
      re[n] = (2 / (n * Math.PI)) * Math.sin(2 * Math.PI * n * duty);
      im[n] = (2 / (n * Math.PI)) * (1 - Math.cos(2 * Math.PI * n * duty));
    }
    waves.set(w, ctx.createPeriodicWave(re, im));
  }
  k = { ctx, noise, waves };
  kits.set(ctx, k);
  return k;
}

let noiseOffset = 0;

interface VoiceSpec {
  wave: Wave;
  freq: number;
  to?: number;
  slide?: number;
  t: number;
  dur: number;
  vol: number;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  lp?: number;
  bp?: number;
  q?: number;
  vib?: { rate: number; depth: number; delay?: number };
  detune?: number;
  pan?: number;
}

/**
 * 소리 하나를 예약한다. 끝나는 시각을 돌려준다.
 * 끝나면(onended) 이 소리가 만든 노드의 연결을 모두 끊는다 — 하루 종일 켜 두는 앱에서
 * 연결된 채 남은 노드가 쌓이면 렌더 그래프가 커져 CPU·메모리가 늘기 때문이다.
 * (패너는 env 앞에 둔다: osc → filt → (pan) → env → out. 그래도 끊는 건 전부 끊는다)
 */
function voice(ctx: BaseAudioContext, out: AudioNode, v: VoiceSpec, onDone?: () => void): number {
  const kit = kitFor(ctx);
  const t0 = v.t;
  const a = Math.max(0.002, v.attack);
  const r = Math.max(0.008, v.release);
  const tEnd = t0 + Math.max(v.dur, a) + r;
  const made: AudioNode[] = [];

  const env = ctx.createGain();
  made.push(env);
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(v.vol, t0 + a);
  const relAt = t0 + Math.max(v.dur, a);
  let level = v.vol;
  if (v.sustain < 1 && v.decay > 0) {
    const tau = v.decay / 3;
    env.gain.setTargetAtTime(v.vol * v.sustain, t0 + a, tau);
    level = v.vol * v.sustain + v.vol * (1 - v.sustain) * Math.exp(-(relAt - t0 - a) / tau);
  }
  env.gain.setValueAtTime(level, relAt);
  env.gain.linearRampToValueAtTime(0, relAt + r);
  env.connect(out);

  // 패너(있으면) → env
  let into: AudioNode = env;
  if (v.pan && typeof (ctx as AudioContext).createStereoPanner === 'function') {
    const p = ctx.createStereoPanner();
    p.pan.value = v.pan;
    p.connect(env);
    made.push(p);
    into = p;
  }

  // 음색 필터 → (패너) → env
  const filt = ctx.createBiquadFilter();
  if (v.bp) {
    filt.type = 'bandpass';
    filt.frequency.value = v.bp;
    filt.Q.value = v.q ?? 1;
  } else {
    filt.type = 'lowpass';
    const def =
      v.wave === 'triangle' ? 4500 : v.wave === 'sine' ? 6000 : v.wave === 'noise' ? 3000 : 2800;
    filt.frequency.value = v.lp ?? def;
    filt.Q.value = v.q ?? 0.6;
  }
  filt.connect(into);
  made.push(filt);
  const head: AudioNode = filt;

  const srcs: AudioScheduledSourceNode[] = [];
  if (v.wave === 'noise') {
    const n = ctx.createBufferSource();
    n.buffer = kit.noise;
    n.loop = true;
    noiseOffset = (noiseOffset + 0.137) % 0.9;
    n.connect(head);
    n.start(t0, noiseOffset);
    srcs.push(n);
  } else {
    const detunes = v.detune ? [-v.detune, v.detune] : [0];
    for (const dt of detunes) {
      const o = ctx.createOscillator();
      const pw = kit.waves.get(v.wave);
      if (pw) o.setPeriodicWave(pw);
      else o.type = v.wave as OscillatorType;
      o.frequency.setValueAtTime(v.freq, t0);
      if (v.to) o.frequency.exponentialRampToValueAtTime(v.to, t0 + (v.slide ?? v.dur));
      o.detune.value = dt;
      if (detunes.length > 1) {
        const g = ctx.createGain();
        g.gain.value = 0.6;
        o.connect(g);
        g.connect(head);
        made.push(g);
      } else o.connect(head);
      if (v.vib) {
        const lfo = ctx.createOscillator();
        lfo.frequency.value = v.vib.rate;
        const depth = ctx.createGain();
        const d = v.vib.delay ?? 0.12;
        depth.gain.setValueAtTime(0, t0);
        depth.gain.setValueAtTime(0, t0 + d);
        depth.gain.linearRampToValueAtTime(v.vib.depth, t0 + d + 0.15);
        lfo.connect(depth);
        depth.connect(o.detune);
        lfo.start(t0);
        lfo.stop(tEnd);
        made.push(lfo, depth);
      }
      o.start(t0);
      srcs.push(o);
    }
  }
  for (const s of srcs) s.stop(tEnd + 0.01);
  made.push(...srcs);
  // 모든 소스가 끝나면 만든 노드를 전부 끊는다
  let left = srcs.length;
  const finish = () => {
    if (--left > 0) return;
    for (const n of made) n.disconnect();
    onDone?.();
  };
  for (const s of srcs) s.onended = finish;
  return tEnd;
}

function drum(
  ctx: BaseAudioContext,
  out: AudioNode,
  kind: 'k' | 's' | 'h' | 'w',
  t: number,
  vel: number,
): void {
  switch (kind) {
    case 'k':
      voice(ctx, out, {
        wave: 'sine',
        freq: 140,
        to: 48,
        slide: 0.09,
        t,
        dur: 0.04,
        vol: 0.7 * vel,
        attack: 0.002,
        decay: 0.08,
        sustain: 0.3,
        release: 0.1,
        lp: 800,
      });
      voice(ctx, out, {
        wave: 'noise',
        freq: 0,
        t,
        dur: 0.006,
        vol: 0.12 * vel,
        attack: 0.001,
        decay: 0,
        sustain: 1,
        release: 0.01,
        lp: 1200,
      });
      break;
    case 's':
      voice(ctx, out, {
        wave: 'noise',
        freq: 0,
        t,
        dur: 0.02,
        vol: 0.38 * vel,
        attack: 0.002,
        decay: 0.05,
        sustain: 0.2,
        release: 0.09,
        bp: 1700,
        q: 0.8,
      });
      voice(ctx, out, {
        wave: 'triangle',
        freq: 190,
        to: 140,
        slide: 0.06,
        t,
        dur: 0.02,
        vol: 0.3 * vel,
        attack: 0.002,
        decay: 0.03,
        sustain: 0.3,
        release: 0.05,
      });
      break;
    case 'h':
      // 부드러운 셰이커: 4kHz 아래 대역에 묶어 쇳소리를 피한다
      voice(ctx, out, {
        wave: 'noise',
        freq: 0,
        t,
        dur: 0.008,
        vol: 0.13 * vel,
        attack: 0.003,
        decay: 0.02,
        sustain: 0.3,
        release: 0.03,
        bp: 3000,
        q: 1.4,
      });
      break;
    case 'w':
      // 낮은 나무 블록: 700Hz 사인이 살짝 내려앉는 '톡' + 아주 작은 나무 결 노이즈.
      // (예전 1250Hz '틱'은 시계 초침처럼 들려 야근에 쫓기는 느낌을 줬다 → 낮추고 줄이고 짧게)
      voice(ctx, out, {
        wave: 'sine',
        freq: 700,
        to: 620,
        slide: 0.03,
        t,
        dur: 0.003,
        vol: 0.075 * vel,
        attack: 0.002,
        decay: 0.03,
        sustain: 0.05,
        release: 0.035,
      });
      voice(ctx, out, {
        wave: 'noise',
        freq: 0,
        t,
        dur: 0.003,
        vol: 0.025 * vel,
        attack: 0.001,
        decay: 0,
        sustain: 1,
        release: 0.01,
        bp: 1100,
        q: 2,
      });
      break;
  }
}

// ───────────────────────────── 믹서 ─────────────────────────────

/** 출력 단계별 상한. analyze.mjs 로 맞춘 값 */
const LEVEL = {
  /** 마스터 = 1 일 때 실제 이득 */
  master: 0.9,
  sfx: 0.75,
  bgm: 0.38,
};

/** 슬라이더(0..1) → 이득. 귀는 로그로 듣기에 제곱 곡선 */
export function sliderToGain(v: number): number {
  const x = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
  return x * x;
}

interface Mixer {
  master: GainNode;
  sfx: GainNode;
  bgm: GainNode;
  sfxEcho: GainNode;
  nodes: AudioNode[];
}

function buildMixer(ctx: BaseAudioContext): Mixer {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.knee.value = 6;
  comp.ratio.value = 12;
  comp.attack.value = 0.003;
  comp.release.value = 0.15;
  const shelf = ctx.createBiquadFilter();
  shelf.type = 'highshelf';
  shelf.frequency.value = 4000;
  shelf.gain.value = -6;
  const master = ctx.createGain();
  const sfx = ctx.createGain();
  const bgm = ctx.createGain();
  sfx.connect(master);
  bgm.connect(master);
  master.connect(shelf);
  shelf.connect(comp);
  comp.connect(ctx.destination);

  // 효과음용 아주 짧은 메아리(작은 방 흉내)
  const sfxEcho = ctx.createGain();
  const d1 = ctx.createDelay(1);
  d1.delayTime.value = 0.067;
  const fb = ctx.createGain();
  fb.gain.value = 0.32;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2400;
  const wet = ctx.createGain();
  wet.gain.value = 0.5;
  sfxEcho.connect(d1);
  d1.connect(lp);
  lp.connect(fb);
  fb.connect(d1);
  lp.connect(wet);
  wet.connect(sfx);
  return {
    master,
    sfx,
    bgm,
    sfxEcho,
    nodes: [comp, shelf, master, sfx, bgm, sfxEcho, d1, fb, lp, wet],
  };
}

/**
 * 음량을 반영한다. smooth 초(시간 상수)에 걸쳐 부드럽게.
 * sfxDelay: 효과음 버스를 줄이기 시작할 때까지 기다리는 시간(초) — 효과음을 끄는 순간 막 낸
 * toggleOff 확인음이 잘리지 않게 한다.
 */
function applyVolumes(
  ctx: BaseAudioContext,
  mx: Mixer,
  cfg: SoundConfig,
  smooth: number,
  sfxDelay = 0,
): void {
  const now = ctx.currentTime;
  const set = (p: AudioParam, v: number, delay = 0) => {
    if (smooth > 0) {
      const t = now + delay;
      p.cancelScheduledValues(now);
      p.setValueAtTime(p.value, now);
      if (delay > 0) p.setValueAtTime(p.value, t);
      p.setTargetAtTime(v, t, smooth);
    } else p.value = v;
  };
  set(mx.master.gain, sliderToGain(cfg.volume.master) * LEVEL.master);
  set(
    mx.sfx.gain,
    cfg.enabled.sfx ? sliderToGain(cfg.volume.sfx) * LEVEL.sfx : 0,
    cfg.enabled.sfx ? 0 : sfxDelay,
  );
  set(mx.bgm.gain, cfg.enabled.bgm ? sliderToGain(cfg.volume.bgm) * LEVEL.bgm : 0);
}

/**
 * 효과음 하나를 예약. 끝나는 시각을 돌려준다.
 * out·send 는 이 소리의 음이 모두 끝나면 끊는다(메아리 꼬리는 믹서의 공용 메아리에 있으므로 끊어도 이어진다).
 */
function scheduleSfx(
  ctx: BaseAudioContext,
  mx: Mixer,
  id: SfxId,
  t: number,
  variant = 0,
  gainMul = 1,
): number {
  const def = SFX[id] as SfxDef;
  const out = ctx.createGain();
  out.gain.value = def.gain * gainMul;
  out.connect(mx.sfx);
  const own: AudioNode[] = [out];
  if (def.echo) {
    const send = ctx.createGain();
    send.gain.value = def.echo;
    out.connect(send);
    send.connect(mx.sfxEcho);
    own.push(send);
  }
  let pending = def.tones.length;
  const onDone = () => {
    if (--pending === 0) for (const n of own) n.disconnect();
  };
  const shift = def.variants
    ? (def.variants[
        ((variant % def.variants.length) + def.variants.length) % def.variants.length
      ] ?? 0)
    : 0;
  let end = t;
  for (const tone of def.tones) {
    const e = voice(
      ctx,
      out,
      {
        wave: tone.wave,
        freq: tone.note === undefined ? 0 : toHz(tone.note, shift),
        to: tone.to === undefined ? undefined : toHz(tone.to, shift),
        slide: tone.slide,
        t: t + tone.at,
        dur: tone.dur,
        vol: tone.vol,
        attack: tone.attack ?? 0.004,
        decay: tone.decay ?? 0,
        sustain: tone.sustain ?? 1,
        release: tone.release ?? 0.04,
        lp: tone.lp,
        bp: tone.bp,
        q: tone.q,
        vib: tone.vib,
        detune: tone.detune,
        pan: tone.pan,
      },
      onDone,
    );
    end = Math.max(end, e);
  }
  return end;
}

/** 덕킹(축하 곡이 나는 동안 배경음악을 줄이는) 비율 */
const DUCK = 0.2;
/** 반복 안 하는 곡이 마지막 음 뒤 울림(메아리)까지 끝났다고 보는 여유(초) */
const SONG_TAIL = 1.5;

/** 곡 재생기: 앞을 조금씩 내다보며 예약한다(이음매 없는 반복) */
class SongPlayer {
  readonly out: GainNode;
  readonly compiled: CompiledSong;
  /** 곡이 평소 내는 이득(덕킹 뒤 되돌릴 값) */
  readonly level: number;
  private _ctx: BaseAudioContext;
  private _song: Song;
  private _buses = new Map<string, AudioNode>();
  private _idx = 0;
  private _origin: number;
  private _scheduledAll = false;
  private _stopped = false;
  private _disposed = false;
  private _extra: AudioNode[] = [];
  /**
   * 반복 안 하는 곡이 울림까지 다 끝나는 컨텍스트 시각. 모든 음을 예약한 뒤에 정해진다.
   * (벽시계 setTimeout 이 아니라 ctx.currentTime 으로 판단해야 탭을 가려 멈춘 동안 일찍 끝나지 않는다)
   */
  endTime = Infinity;

  constructor(
    ctx: BaseAudioContext,
    dest: AudioNode,
    id: SongId,
    startAt: number,
    fadeIn: number,
    gainMul = 1,
    startDucked = false,
  ) {
    this._ctx = ctx;
    this._song = SONGS[id] as Song;
    this.compiled = compiledCache(id);
    this._origin = startAt;
    this.out = ctx.createGain();
    this.level = this._song.gain * gainMul;
    this.out.gain.setValueAtTime(0, startAt);
    this.out.gain.linearRampToValueAtTime(
      this.level * (startDucked ? DUCK : 1),
      startAt + Math.max(0.01, fadeIn),
    );
    this.out.connect(dest);

    let echoIn: AudioNode | null = null;
    const e = this._song.echo;
    if (e) {
      echoIn = ctx.createGain();
      const d = ctx.createDelay(2);
      d.delayTime.value = (60 / this._song.bpm) * e.beats;
      const fb = ctx.createGain();
      fb.gain.value = e.feedback;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = e.lp;
      const wet = ctx.createGain();
      wet.gain.value = e.mix;
      echoIn.connect(d);
      d.connect(lp);
      lp.connect(fb);
      fb.connect(d);
      lp.connect(wet);
      wet.connect(this.out);
      this._extra.push(echoIn, d, fb, lp, wet);
    }
    const canPan = typeof (ctx as AudioContext).createStereoPanner === 'function';
    for (const [name, inst] of Object.entries(this._song.instruments)) {
      const bus = ctx.createGain();
      bus.gain.value = inst.vol;
      // 자리(pan)는 악기 버스마다 패너 하나로 — 음마다 패너를 만들지 않는다
      if (inst.pan && canPan) {
        const p = ctx.createStereoPanner();
        p.pan.value = inst.pan;
        bus.connect(p);
        p.connect(this.out);
        this._extra.push(p);
      } else bus.connect(this.out);
      if (echoIn && inst.echo) {
        const s = ctx.createGain();
        s.gain.value = inst.echo;
        bus.connect(s);
        s.connect(echoIn);
        this._extra.push(s);
      }
      this._buses.set(name, bus);
      this._extra.push(bus);
    }
  }

  /** 더 낼 것이 없다(멈췄거나, 반복 안 하는 곡의 음을 다 예약했다) */
  get done(): boolean {
    return this._stopped || this._scheduledAll;
  }

  /** now 부터 horizon 까지의 음을 예약한다 */
  pump(now: number, horizon: number): void {
    const ev = this.compiled.events;
    if (this.done || ev.length === 0) return;
    let guard = 0;
    while (guard++ < 10000) {
      if (this._idx >= ev.length) {
        if (!this._song.loop) {
          this._scheduledAll = true;
          this.endTime = this._origin + this.compiled.seconds + SONG_TAIL;
          return;
        }
        this._idx = 0;
        this._origin += this.compiled.seconds;
      }
      const e = ev[this._idx] as NoteEvent;
      const t = this._origin + e.t;
      if (t > horizon) return;
      if (t >= now - 0.005) this._play(e, t);
      this._idx++;
    }
  }

  private _play(e: NoteEvent, t: number): void {
    const bus = this._buses.get(e.inst);
    if (!bus) return;
    if (e.drum) {
      drum(this._ctx, bus, e.drum, t, e.vel);
      return;
    }
    const inst = this._song.instruments[e.inst] as Instrument;
    voice(this._ctx, bus, {
      wave: inst.wave,
      freq: midiToHz(e.midi + (inst.shift ?? 0)),
      t,
      dur: e.dur * (inst.gate ?? 0.92),
      vol: e.vel,
      attack: inst.attack ?? 0.01,
      decay: inst.decay ?? 0,
      sustain: inst.sustain ?? 1,
      release: inst.release ?? 0.08,
      lp: inst.lp,
      q: inst.q,
      vib: inst.vib,
      detune: inst.detune,
    });
  }

  /** 덕킹 켜기/끄기. 지금 값을 붙잡은 뒤 옮겨 간다(진행 중인 페이드인을 0 으로 되돌리지 않는다) */
  setDuck(on: boolean): void {
    if (this._stopped) return;
    const t = this._ctx.currentTime;
    const g = this.out.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.setTargetAtTime(this.level * (on ? DUCK : 1), t, on ? 0.08 : 0.6);
  }

  fadeOut(sec: number): void {
    if (this._stopped) return;
    const t = this._ctx.currentTime;
    const g = this.out.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + sec);
    this._stopped = true;
    // 이미 예약된 음은 페이드 뒤에도 잠깐 돌 수 있으니 여유를 두고 끊는다
    setTimeout(() => this.dispose(), (sec + 2) * 1000);
  }

  /** 곡이 만든 버스·메아리(되먹임 고리 포함)를 모두 끊는다. 두 번 불러도 된다 */
  dispose(): void {
    if (this._disposed) return;
    this._disposed = true;
    this._stopped = true;
    this.out.disconnect();
    for (const n of this._extra) n.disconnect();
  }
}

const compiled = new Map<string, CompiledSong>();
export function compiledCache(id: SongId): CompiledSong {
  let c = compiled.get(id);
  if (!c) {
    c = compileSong(id, SONGS[id] as Song);
    compiled.set(id, c);
  }
  return c;
}

// ───────────────────────────── 엔진(실시간) ─────────────────────────────

const LOOKAHEAD = 0.35;
/** 브라우저가 '사용자 조작'으로 인정하는 이벤트(iOS 는 touchend/click) */
const GESTURES = ['pointerup', 'click', 'keydown', 'touchend'] as const;
const TICK_MS = 60;
/**
 * 아무것도 안 울린 채 이만큼 지나면 컨텍스트를 쉬게 한다(전지·CPU).
 * 너무 짧으면 블루투스·USB 헤드셋이 매번 깨어나느라 첫 소리가 늦거나 앞이 잘린다 → 90초.
 */
const IDLE_SUSPEND_MS = 90_000;
/** 효과음을 끌 때 버스를 줄이기 전에 기다리는 시간(초). 끄기 직전에 낸 toggleOff 가 들리게 */
const SFX_OFF_GRACE = 0.25;

type Listener = (state: EngineState) => void;
export interface EngineState {
  ready: boolean;
  context: AudioContextState | 'none';
  bgm: SongId | null;
  playing: SongId | null;
  /** 축하 곡이 나는 중 */
  jingle: SongId | null;
  config: SoundConfig;
}

export class SoundEngine {
  private _ctx: AudioContext | null = null;
  private _mx: Mixer | null = null;
  private _cfg: SoundConfig = cloneConfig(DEFAULT_CONFIG);
  private _want: SongId | null = null;
  private _player: SongPlayer | null = null;
  private _jingle: SongPlayer | null = null;
  private _timer: ReturnType<typeof setInterval> | null = null;
  private _idleTimer: ReturnType<typeof setTimeout> | null = null;
  private _hiddenSuspend = false;
  private _idleSuspend = false;
  private _last = new Map<string, number>();
  private _streak = new Map<string, number>();
  private _active = 0;
  private _listeners = new Set<Listener>();
  private _onVis = () => this._visibility();
  /**
   * 사용자 조작마다:
   * - iOS 등에서 컨텍스트가 'interrupted' 로 멈췄고 배경음악이 돌아야 하면 되살린다.
   * - 쉬던(idle) 컨텍스트는 pointerdown 에서 미리 깨워, 뒤따르는 click 의 효과음이 늦지 않게 한다.
   */
  private _onGesture = () => {
    const ctx = this._ctx;
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed' || document.hidden) return;
    const wantSound = this._player || this._jingle || (this._idleSuspend && this._cfg.enabled.sfx);
    if (!wantSound) return;
    this._hiddenSuspend = false;
    this._idleSuspend = false;
    void ctx.resume().catch(() => undefined);
  };

  /** 설정을 반영한다(저장된 값을 앱 시작 때 넣어도 소리는 안 난다 — init 전이므로) */
  configure(cfg: Partial<{ enabled: Partial<Enabled>; volume: Partial<Volumes> }>): void {
    const wasSfx = this._cfg.enabled.sfx;
    this._cfg = {
      enabled: { ...this._cfg.enabled, ...cfg.enabled },
      volume: { ...this._cfg.volume, ...cfg.volume },
    };
    const sfxTurnedOff = wasSfx && !this._cfg.enabled.sfx;
    if (this._ctx && this._mx)
      applyVolumes(this._ctx, this._mx, this._cfg, 0.04, sfxTurnedOff ? SFX_OFF_GRACE : 0);
    this._syncBgm();
    this._emit();
  }

  setEnabled(e: Partial<Enabled>): void {
    this.configure({ enabled: e });
  }

  setVolumes(v: Partial<Volumes>): void {
    this.configure({ volume: v });
  }

  get config(): SoundConfig {
    return cloneConfig(this._cfg);
  }

  /**
   * 반드시 사용자 조작(click/keydown) 처리 안에서 부른다. 컨텍스트를 만들고 resume 한다.
   * 이미 있으면 resume 만. 소리가 날 수 있게 되면 true.
   */
  async init(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return false;
    if (!this._ctx) {
      // iOS 17+: 'ambient' 는 무음 스위치를 따르고 다른 앱 음악을 끊지 않는다
      const nav = navigator as unknown as { audioSession?: { type: string } };
      try {
        if (nav.audioSession) nav.audioSession.type = 'ambient';
      } catch {
        /* 지원 안 함 */
      }
      this._ctx = new Ctor();
      this._mx = buildMixer(this._ctx);
      applyVolumes(this._ctx, this._mx, this._cfg, 0);
      document.addEventListener('visibilitychange', this._onVis);
      window.addEventListener('pointerdown', this._onGesture, { passive: true });
      for (const ev of GESTURES) window.addEventListener(ev, this._onGesture, { passive: true });
      this._ctx.onstatechange = () => this._emit();
    }
    try {
      if (this._ctx.state !== 'running') await this._ctx.resume();
    } catch {
      /* 정책상 거부 — 다음 조작 때 다시 */
    }
    this._idleSuspend = false;
    this._syncBgm();
    this._touch();
    this._emit();
    return this._ctx.state === 'running';
  }

  private _disarm: (() => void) | null = null;

  /**
   * 앱 시작 때 한 번 부른다. 저장된 설정이 '켬'이면 첫 사용자 조작(클릭·키·터치)에서 init 한다.
   * (설정이 꺼져 있으면 아무것도 만들지 않는다. 켜는 스위치는 직접 init 을 부른다)
   */
  armUnlock(): () => void {
    this._disarm?.();
    const h = () => {
      if (this._cfg.enabled.sfx || this._cfg.enabled.bgm) {
        off();
        void this.init();
      }
    };
    const off = () => {
      for (const ev of GESTURES) window.removeEventListener(ev, h, true);
      if (this._disarm === off) this._disarm = null;
    };
    for (const ev of GESTURES) window.addEventListener(ev, h, true);
    this._disarm = off;
    return off;
  }

  get ready(): boolean {
    return !!this._ctx && this._ctx.state === 'running';
  }

  /**
   * 효과음. 꺼져 있거나 init 전이면 아무 일도 하지 않는다(컨텍스트를 새로 만들지 않음).
   * 효과음 스위치를 끌 때는 setEnabled({ sfx: false }) 바로 앞에서 playSfx('toggleOff') 를 부르면
   * 버스가 SFX_OFF_GRACE 동안 열려 있어 끝까지 들린다.
   */
  playSfx(id: SfxId, opts: { variant?: number } = {}): void {
    const ctx = this._ctx;
    const mx = this._mx;
    if (
      !ctx ||
      !mx ||
      !this._cfg.enabled.sfx ||
      this._cfg.volume.sfx <= 0 ||
      this._cfg.volume.master <= 0
    )
      return;
    if (document.hidden || ctx.state === 'closed') return;
    const def = SFX[id] as SfxDef | undefined;
    if (!def) return;
    const now = ctx.currentTime;
    const lastT = this._last.get(id) ?? -Infinity;
    if (now - lastT < (def.minGap ?? 0.04)) return;
    if (this._active >= 8) return;
    // 연타 줄이기
    let mul = 1;
    if (def.streak) {
      const n = now - lastT < def.streak.window ? (this._streak.get(id) ?? 0) + 1 : 0;
      this._streak.set(id, n);
      mul = 10 ** (-Math.min(def.streak.maxDb, n * def.streak.stepDb) / 20);
    }
    this._last.set(id, now);
    const go = () => {
      const t = ctx.currentTime + 0.005;
      const end = scheduleSfx(ctx, mx, id, t, opts.variant ?? 0, mul);
      this._active++;
      setTimeout(() => (this._active = Math.max(0, this._active - 1)), (end - t) * 1000 + 50);
      this._touch();
    };
    if (ctx.state === 'running') go();
    else {
      this._idleSuspend = false;
      void ctx.resume().then(
        () => ctx.state === 'running' && go(),
        () => undefined,
      );
    }
  }

  /** 바라는 반복 배경음악(dayLoop/nightLoop) 또는 null. 켜져 있고 init 된 경우에만 실제로 울린다 */
  setBgm(id: SongId | null): void {
    if (id && !(SONGS[id] as Song).loop) {
      this.playJingle(id);
      return;
    }
    this._want = id;
    this._syncBgm();
    this._emit();
  }

  /**
   * 반복 안 하는 짧은 곡(celebrate). 도는 배경음악을 잠깐 줄였다가 되돌린다.
   * 효과음이나 배경음악 중 하나라도 켜져 있으면 난다(효과음이 켜져 있으면 효과음 버스로).
   */
  playJingle(id: SongId): void {
    const ctx = this._ctx;
    if (!ctx || document.hidden || ctx.state === 'closed') return;
    if (!this._cfg.enabled.sfx && !this._cfg.enabled.bgm) return;
    if (ctx.state !== 'running') {
      this._idleSuspend = false;
      void ctx.resume().then(
        () => ctx.state === 'running' && this._startJingle(id),
        () => undefined,
      );
      return;
    }
    this._startJingle(id);
  }

  private _startJingle(id: SongId): void {
    const ctx = this._ctx;
    const mx = this._mx;
    if (!ctx || !mx) return;
    // 앞 축하 곡은 짧게 접는다. 덕킹은 '지금 축하 곡이 있는가' 하나로만 판단하므로
    // 앞 곡의 끝이 새 곡 도중에 배경음악을 되살리는 일이 없다.
    this._jingle?.fadeOut(0.2);
    const viaSfx = this._cfg.enabled.sfx;
    // 곡 gain 은 효과음 버스 기준. 배경음악 버스로 낼 때는 두 버스의 '상한(LEVEL)' 차이만 보정한다.
    // → 효과음·배경음악 슬라이더가 같을 때 같은 크기. 슬라이더가 다르면 배경음악 슬라이더를 따른다
    //   (효과음이 꺼진 사람에게는 효과음 슬라이더가 의미 없으므로).
    const j = new SongPlayer(
      ctx,
      viaSfx ? mx.sfx : mx.bgm,
      id,
      ctx.currentTime + 0.05,
      0.02,
      viaSfx ? 1 : LEVEL.sfx / LEVEL.bgm,
    );
    this._jingle = j;
    this._player?.setDuck(true);
    this._ensureTimer();
    j.pump(ctx.currentTime, ctx.currentTime + LOOKAHEAD);
    this._emit();
  }

  /** 축하 곡이 울림까지 끝났을 때(타이머 틱에서 ctx.currentTime 으로 판단) */
  private _endJingle(j: SongPlayer): void {
    j.dispose();
    if (this._jingle !== j) return;
    this._jingle = null;
    this._player?.setDuck(false);
    this._maybeStopTimer();
    this._touch();
    this._emit();
  }

  onChange(fn: Listener): () => void {
    this._listeners.add(fn);
    fn(this.state);
    return () => this._listeners.delete(fn);
  }

  get state(): EngineState {
    return {
      ready: this.ready,
      context: this._ctx?.state ?? 'none',
      bgm: this._want,
      playing: this._player ? (this._player.compiled.id as SongId) : null,
      jingle: this._jingle ? (this._jingle.compiled.id as SongId) : null,
      config: this.config,
    };
  }

  dispose(): void {
    if (this._timer) clearInterval(this._timer);
    if (this._idleTimer) clearTimeout(this._idleTimer);
    this._timer = null;
    this._idleTimer = null;
    document.removeEventListener('visibilitychange', this._onVis);
    window.removeEventListener('pointerdown', this._onGesture);
    for (const ev of GESTURES) window.removeEventListener(ev, this._onGesture);
    this._disarm?.();
    const ctx = this._ctx;
    this._player?.dispose();
    this._jingle?.dispose();
    this._ctx = null;
    this._mx = null;
    this._player = null;
    this._jingle = null;
    if (ctx) void ctx.close().catch(() => undefined);
    this._emit();
  }

  // ── 내부 ──

  private _syncBgm(): void {
    const ctx = this._ctx;
    const mx = this._mx;
    if (!ctx || !mx) return;
    const want = this._cfg.enabled.bgm && this._cfg.volume.bgm > 0 ? this._want : null;
    const cur = this._player;
    if (cur && (!want || cur.compiled.id !== want)) {
      cur.fadeOut(0.8);
      this._player = null;
    }
    if (want && !this._player) {
      if (ctx.state !== 'running') {
        this._idleSuspend = false;
        void ctx.resume().catch(() => undefined);
      }
      // 축하 곡이 나는 중이면 줄인 크기로 들어온다
      const p = new SongPlayer(ctx, mx.bgm, want, ctx.currentTime + 0.08, 2.0, 1, !!this._jingle);
      this._player = p;
      this._ensureTimer();
      p.pump(ctx.currentTime, ctx.currentTime + LOOKAHEAD);
    }
    this._maybeStopTimer();
    this._touch();
  }

  private _ensureTimer(): void {
    if (this._timer) return;
    this._timer = setInterval(() => {
      const ctx = this._ctx;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      this._player?.pump(now, now + LOOKAHEAD);
      const j = this._jingle;
      if (j) {
        j.pump(now, now + LOOKAHEAD);
        if (now >= j.endTime) this._endJingle(j);
      }
    }, TICK_MS);
  }

  private _maybeStopTimer(): void {
    if (!this._player && !this._jingle && this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }

  /** 아무것도 안 울리면 잠시 뒤 컨텍스트를 쉬게 해 전지·CPU 를 아낀다 */
  private _touch(): void {
    if (this._idleTimer) clearTimeout(this._idleTimer);
    this._idleTimer = setTimeout(() => {
      const ctx = this._ctx;
      if (ctx && ctx.state === 'running' && !this._player && !this._jingle && this._active === 0) {
        this._idleSuspend = true;
        void ctx.suspend();
      }
    }, IDLE_SUSPEND_MS);
  }

  private _visibility(): void {
    const ctx = this._ctx;
    if (!ctx) return;
    if (document.hidden) {
      if (ctx.state === 'running') {
        this._hiddenSuspend = true;
        void ctx.suspend();
      }
    } else if (this._hiddenSuspend) {
      this._hiddenSuspend = false;
      // 멈췄던 시각에서 그대로 이어진다(currentTime 이 멈춰 있었으므로 예약이 밀리지 않는다)
      if (this._player || this._jingle) void ctx.resume().catch(() => undefined);
      else this._idleSuspend = true; // 다음 조작에서 미리 깨운다
    }
  }

  private _emit(): void {
    const s = this.state;
    for (const fn of this._listeners) fn(s);
  }
}

// 앱에서 바로 쓰는 단일 인스턴스
export const engine = new SoundEngine();
export const init = (): Promise<boolean> => engine.init();
export const playSfx = (id: SfxId, opts?: { variant?: number }): void => engine.playSfx(id, opts);
export const setBgm = (id: SongId | null): void => engine.setBgm(id);
export const playJingle = (id: SongId): void => engine.playJingle(id);
export const setVolumes = (v: Partial<Volumes>): void => engine.setVolumes(v);
export const setEnabled = (e: Partial<Enabled>): void => engine.setEnabled(e);
export const configure = (
  c: Partial<{ enabled: Partial<Enabled>; volume: Partial<Volumes> }>,
): void => engine.configure(c);
export const dispose = (): void => engine.dispose();
export const armUnlock = (): (() => void) => engine.armUnlock();

/** 효과음 데이터만으로 계산한 길이(초, 메아리 꼬리 제외) — 단위 테스트용 */
export function sfxDuration(def: SfxDef): number {
  return Math.max(
    ...def.tones.map(
      (t) => t.at + Math.max(t.dur, t.attack ?? 0.004) + Math.max(0.008, t.release ?? 0.04),
    ),
  );
}

// ───────────────────────────── 오프라인 렌더(분석·테스트) ─────────────────────────────

export interface RenderRequest {
  kind: 'sfx' | 'song';
  id: string;
  variant?: number;
  /** 곡: 반복 횟수(이음매 확인용 2) */
  loops?: number;
  sampleRate?: number;
  volume?: Partial<Volumes>;
  /** 곡을 효과음 버스로(축하 곡의 실제 경로) */
  viaSfx?: boolean;
}

export async function renderOffline(req: RenderRequest): Promise<AudioBuffer> {
  const sr = req.sampleRate ?? 48000;
  const cfg: SoundConfig = {
    enabled: { sfx: true, bgm: true },
    volume: { ...DEFAULT_CONFIG.volume, ...req.volume },
  };
  let seconds: number;
  if (req.kind === 'sfx') seconds = 3;
  else {
    const c = compiledCache(req.id as SongId);
    seconds = c.seconds * (req.loops ?? 1) + 2;
  }
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sr), sr);
  const mx = buildMixer(ctx);
  applyVolumes(ctx, mx, cfg, 0);
  if (req.kind === 'sfx') {
    scheduleSfx(ctx, mx, req.id as SfxId, 0.01, req.variant ?? 0);
  } else {
    const song = SONGS[req.id as SongId] as Song;
    // 엔진의 playJingle 과 같은 보정: 반복 안 하는 곡을 배경음악 버스로 낼 때 버스 상한(LEVEL) 차이만큼 올림
    // (슬라이더 값 차이는 보정하지 않는다 — 기본값 효과음 0.8 · 배경음악 0.5 에서는 효과음 경로보다 약 8dB 작다)
    const mul = !song.loop && !req.viaSfx ? LEVEL.sfx / LEVEL.bgm : 1;
    const p = new SongPlayer(ctx, req.viaSfx ? mx.sfx : mx.bgm, req.id as SongId, 0, 0.01, mul);
    const c = p.compiled;
    const loops = song.loop ? (req.loops ?? 1) : 1;
    const total = c.seconds * loops - 1e-6;
    // 실시간처럼 조금씩 예약한다(한꺼번에 만들면 수천 개 노드가 처음부터 돌아 렌더가 매우 느려진다)
    const CHUNK = 1;
    p.pump(0, Math.min(CHUNK * 1.5, total));
    for (let t = CHUNK; t < total; t += CHUNK) {
      void ctx.suspend(t).then(() => {
        p.pump(t, Math.min(t + CHUNK * 1.5, total));
        void ctx.resume();
      });
    }
  }
  return ctx.startRendering();
}

export const SFX_IDS = Object.keys(SFX) as SfxId[];
export const SONG_IDS = Object.keys(SONGS) as SongId[];
export { SFX, SONGS };
