// 소리(#24) 엔진·데이터의 단위 테스트(노드에서 돈다 — AudioContext 없이 데이터·컴파일만 검사).
// 실제 재생(기본 꺼짐·켜면 만듦·탭 가리면 멈춤)은 tests/e2e/sound.spec.ts 가 본다.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  SFX,
  SONGS,
  DEFAULT_CONFIG,
  cloneConfig,
  compileSong,
  parseChord,
  noteToMidi,
  sfxDuration,
  sliderToGain,
  type Song,
  type SfxDef,
} from '../../src/lib/sound/engine.ts';
import { CUE_SOUNDS, engineConfig, trackFor } from '../../src/lib/app/sound.svelte.ts';
import { CUE_NAMES } from '../../src/lib/fx/cues.ts';
import { defaultSound } from '../../src/lib/store/defaults.ts';

/** 낮 곡(F 장조)과 밤 곡(A 단조)이 함께 쓰는 음: C D E F G A */
const SHARED = [0, 2, 4, 5, 7, 9];
const pc = (m: number) => ((m % 12) + 12) % 12;

const LONG_OK: Record<string, number> = { promotion: 2.2, hatch: 1.0, badge: 0.8 };

describe('효과음 데이터', () => {
  for (const [id, def] of Object.entries(SFX) as Array<[string, SfxDef]>) {
    it(`${id}: 길이·음역·음량 범위`, () => {
      expect(sfxDuration(def)).toBeLessThanOrEqual(LONG_OK[id] ?? 0.6);
      for (const t of def.tones) {
        expect(t.vol).toBeGreaterThan(0);
        expect(t.vol).toBeLessThanOrEqual(1);
        // 기본음은 1.6kHz 아래(E6 = 1319Hz, A6 = 1760Hz 는 사인 배음으로만 허용)
        if (typeof t.note === 'string' && t.wave !== 'sine')
          expect(noteToMidi(t.note)).toBeLessThanOrEqual(noteToMidi('E6'));
        expect(t.attack ?? 0.004).toBeGreaterThanOrEqual(0.001);
      }
      expect(def.gain).toBeGreaterThan(0);
      expect(def.gain).toBeLessThanOrEqual(3);
    });
  }
});

describe('곡 데이터', () => {
  for (const [id, song] of Object.entries(SONGS) as Array<[string, Song]>) {
    it(`${id}: 컴파일·마디·템포`, () => {
      const c = compileSong(id, song);
      expect(c.events.length).toBeGreaterThan(0);
      expect(song.bpm).toBeGreaterThanOrEqual(song.loop ? 60 : 60);
      if (song.loop) {
        expect(song.bpm).toBeLessThanOrEqual(96);
        expect(c.bars).toBeGreaterThanOrEqual(16);
        expect(c.bars).toBeLessThanOrEqual(32);
        // 반복 곡은 마지막 사건이 곡 길이 안에서 시작한다(이음매 넘어 예약되지 않음)
        expect(Math.max(...c.events.map((e) => e.t))).toBeLessThan(c.seconds);
      }
      for (const sec of Object.values(song.sections)) {
        for (const line of sec.lead ?? [])
          expect([8, 12, 16]).toContain(line.trim().split(/\s+/).length);
        for (const ch of sec.chords)
          for (const sym of ch.split(/\s+/)) expect(() => parseChord(sym)).not.toThrow();
      }
    });
  }
});

describe('음량 곡선', () => {
  it('0..1 → 제곱, 범위 밖은 자른다', () => {
    expect(sliderToGain(0)).toBe(0);
    expect(sliderToGain(0.5)).toBeCloseTo(0.25);
    expect(sliderToGain(2)).toBe(1);
    expect(sliderToGain(Number.NaN)).toBe(0);
  });
});

describe('조성 맞춤(배경음악 위에 겹쳐도 반음 부딪힘 없음)', () => {
  for (const [id, def] of Object.entries(SFX) as Array<[string, SfxDef]>) {
    it(`${id}: 음높이(변형·미끄러짐 끝 포함)가 C D E F G A 안`, () => {
      for (const sh of def.variants ?? [0])
        for (const t of def.tones)
          for (const n of [t.note, t.to])
            if (typeof n === 'string')
              expect(SHARED, `${id} +${sh} ${n}`).toContain(pc(noteToMidi(n) + sh));
    });
  }
  it('celebrate: 선율·화음이 C D E F G A 안(B♭ 없음)', () => {
    const c = compileSong('celebrate', SONGS.celebrate as Song);
    for (const m of c.melody) expect(SHARED).toContain(pc(m.midi));
    for (const ch of c.chordTimeline) for (const t of ch.chord.tones) expect(SHARED).toContain(t);
  });
});

describe('들음 피로·흉내 방지', () => {
  it('error: 음을 휘거나 떨지 않는다', () => {
    for (const t of (SFX.error as SfxDef).tones) {
      expect(t.to).toBeUndefined();
      expect(t.vib).toBeUndefined();
    }
  });
  it('eggReact: 연타 간격 0.1초 이상, 연타 줄이기 있음, 변형은 한 옥타브 안', () => {
    const d = SFX.eggReact as SfxDef;
    expect(d.minGap ?? 0).toBeGreaterThanOrEqual(0.1);
    expect(d.streak?.maxDb ?? 0).toBeGreaterThan(0);
    const v = d.variants ?? [0];
    expect(Math.max(...v) - Math.min(...v)).toBeLessThanOrEqual(12 + 4);
    expect(Math.max(...v)).toBeLessThan(12);
  });
  it('celebrate: 첫 마디가 셋잇단(12칸) 분산화음으로 시작하지 않는다', () => {
    const first = (SONGS.celebrate as Song).sections.main?.lead?.[0] ?? '';
    expect(first.trim().split(/\s+/).length).not.toBe(12);
  });
  it('nightLoop: 1kHz 넘는 째깍 타악기(시계 틱)를 쓰지 않는다', () => {
    for (const pat of Object.values((SONGS.nightLoop as Song).drums))
      expect(Object.keys(pat)).not.toContain('t');
  });
});

describe('대상 브라우저 호환(chrome88·safari14·firefox78)', () => {
  const src = ['engine.ts', 'sfx.ts', 'music.ts']
    .map((f) => readFileSync(new URL(`../../src/lib/sound/${f}`, import.meta.url), 'utf8'))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  it('structuredClone 을 부르지 않는다', () => expect(src).not.toMatch(/structuredClone\s*\(/));
  it('클래스 비공개 멤버(#x)를 쓰지 않는다', () =>
    expect(src).not.toMatch(/(?:^|[\s.])#[A-Za-z_]\w*/m));
  it('기본 설정은 모두 꺼짐, 복사본은 원본과 따로', () => {
    expect(DEFAULT_CONFIG.enabled).toEqual({ sfx: false, bgm: false });
    const c = cloneConfig(DEFAULT_CONFIG);
    c.enabled.sfx = true;
    c.volume.master = 0;
    expect(DEFAULT_CONFIG.enabled.sfx).toBe(false);
    expect(DEFAULT_CONFIG.volume.master).toBe(0.8);
  });
});

describe('앱 연결(src/lib/app/sound.svelte.ts)', () => {
  it('저장 기본값은 효과음·배경음악 모두 꺼짐', () => {
    const d = defaultSound();
    expect([d.sfx, d.bgm]).toEqual([false, false]);
    expect(engineConfig(d).enabled).toEqual({ sfx: false, bgm: false });
  });
  it('음량 0~100 을 0~1 로, 범위 밖·NaN 은 자른다', () => {
    const c = engineConfig({
      ...defaultSound(),
      master: 150,
      sfxVolume: -3,
      bgmVolume: Number.NaN,
    });
    expect(c.volume).toEqual({ master: 1, sfx: 0, bgm: 0 });
    expect(engineConfig(defaultSound()).volume).toEqual({ master: 0.8, sfx: 0.8, bgm: 0.5 });
  });
  it('신호 → 효과음: 아는 신호·있는 효과음만', () => {
    for (const [cue, entry] of Object.entries(CUE_SOUNDS)) {
      expect(CUE_NAMES as readonly string[], cue).toContain(cue);
      expect(Object.keys(SFX), cue).toContain(entry?.sfx);
    }
    // 한 사건에 소리는 한 번: 연출의 사이 단계는 소리가 없다
    for (const quiet of ['hatch-start', 'greet', 'evolve', 'confetti'] as const)
      expect(CUE_SOUNDS[quiet], quiet).toBeUndefined();
  });
  it('곡 고르기: auto 와 모르는 곡은 야근 모드를 따른다', () => {
    expect(trackFor('auto', false)).toBe('dayLoop');
    expect(trackFor('auto', true)).toBe('nightLoop');
    expect(trackFor('day', true)).toBe('dayLoop');
    expect(trackFor('night', false)).toBe('nightLoop');
    expect(trackFor('future-song', true)).toBe('nightLoop');
  });
});
