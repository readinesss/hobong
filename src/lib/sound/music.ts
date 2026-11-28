/**
 * 배경음악 데이터(새로 작곡). sound.ts 의 compileSong 이 음표 사건으로 바꾼다.
 *
 * 표기
 * - chords: 마디마다 화음. 'Em7 A7' = 두 박씩.
 * - lead: 마디마다 칸 목록. 음이름 · '-' 앞 음 이음 · '.' 쉼. 8칸 = 8분음(12칸 = 셋잇단).
 * - comp(반주): X 화음, x 약한 화음 / bass: R 근음, 5 5도, A 다음 근음으로 반음 접근 / arp: 보이싱 번호.
 * - drums: 16칸(16분음). x 보통, o 약하게.
 * - 화음 보이싱은 근음을 뺀 닫힌 자리(가장 가까운 자리로 이어 가기)로 엔진이 자동으로 고른다.
 */
import type { Song } from './engine.ts';

export const SONGS = {
  /**
   * dayLoop — 홈 낮. F 장조, 84 BPM, 가벼운 셔플(뒷박 +0.08박). 32마디 = 91.4초 반복.
   *
   * 화성
   *  A(8): Fmaj7 | Em7 A7 | Dm7 | Cm7 F7 | B♭maj7 | Am7 D7 | Gm7 | Gm7 C7
   *        — I 에서 출발해 '부속 ii–V' 로 vi(Dm)·IV(B♭)·ii(Gm) 를 차례로 찾아가는 4도권 하강. 끝 C7 → 다음 B 의 B♭.
   *  B(8): B♭maj7 | C/B♭ | Am7 | Dm7 | Gm7 | Am7 Dm7 | B♭maj7 | C7sus4 C7
   *        — IV 위에서 V 를 겹친 리디안 빛(C/B♭) → iii–vi → ii → IV → V(sus→7). 끝 C7 → 처음 Fmaj7(V–I) 이 반복 이음매.
   * 선율
   *  A: 1–2마디 동기(3·5·7음을 오르고 계단으로 내려옴)를 3–4마디에서 한 단계 아래로 되풀이(반복 진행과 맞물림).
   *     5–8마디는 대답: 길게 숨 쉰 뒤 8마디 끝 C5 가 B 첫 음 D5 로 이어진다.
   *  B: 9–10마디 같은 리듬으로 3도 위로(D-F → E-G), 13마디 G 단7 화음을 펼쳐 올라 14마디 F5 정점, 16마디 sus4→3도 해결(F→E) 후
   *     G4 → (처음) A4 로 한 걸음 올라 이음매가 매끄럽다.
   * 배치(form): A(사각파 선율+반주) → B → A'(선율을 한 옥타브 아래 삼각파로, 반주 대신 분산화음) → B'(전체 + 분산화음)
   * 리듬 밀도: 선율 마디당 3~5 음, 베이스 마디당 4 음, 반주 4 타.
   */
  dayLoop: {
    title: '낮의 호봉 (홈)',
    notes: 'F 장조 84BPM 셔플, 32마디(A-B-A′-B′). 부속 ii–V 하강 + 리디안 빛. 끝 C7→Fmaj7 로 반복.',
    bpm: 84,
    swing: 0.08,
    loop: true,
    gain: 1.07,
    echo: { beats: 0.75, feedback: 0.28, mix: 0.35, lp: 1800 },
    instruments: {
      lead: {
        wave: 'pulse25',
        vol: 0.34,
        attack: 0.012,
        decay: 0.5,
        sustain: 0.65,
        release: 0.12,
        lp: 2000,
        vib: { rate: 5, depth: 10, delay: 0.22 },
        echo: 0.35,
        gate: 0.96,
      },
      leadSoft: {
        wave: 'triangle',
        vol: 0.5,
        shift: -12,
        attack: 0.015,
        decay: 0.5,
        sustain: 0.7,
        release: 0.15,
        vib: { rate: 5, depth: 8, delay: 0.25 },
        echo: 0.4,
        gate: 0.92,
      },
      comp: {
        wave: 'square',
        vol: 0.075,
        attack: 0.008,
        decay: 0.3,
        sustain: 0.35,
        release: 0.12,
        lp: 1100,
        pan: 0.2,
        echo: 0.25,
        gate: 0.95,
      },
      arp: {
        wave: 'triangle',
        vol: 0.18,
        attack: 0.004,
        decay: 0.2,
        sustain: 0.25,
        release: 0.1,
        shift: 12,
        pan: -0.25,
        echo: 0.45,
        gate: 0.6,
      },
      bass: { wave: 'triangle', vol: 0.4, attack: 0.006, release: 0.07, lp: 1200, gate: 0.94 },
      drums: { wave: 'noise', vol: 0.5 },
    },
    comp: 'X - - x X - - x',
    bass: 'R - - 5 R - . A',
    arp: '1 2 3 5 4 3 2 3',
    drums: {
      basic: { k: 'x.........x.....', s: '....x.......x...', h: 'o.x.o.x.o.x.o.x.' },
      light: { k: 'x.........x.....', s: '....o.......o...', h: '..x...x...x...x.' },
      fill: { k: 'x.........x.x...', s: '....x.......x.oo', h: 'o.x.o.x.o.x.....' },
    },
    defaultDrums: 'basic',
    sections: {
      A: {
        chords: ['Fmaj7', 'Em7 A7', 'Dm7', 'Cm7 F7', 'Bbmaj7', 'Am7 D7', 'Gm7', 'Gm7 C7'],
        lead: [
          'A4 - - C5 E5 - D5 C5',
          'D5 - B4 G4 A4 - - .',
          'F4 - - A4 C5 - Bb4 A4',
          'Bb4 - G4 Eb4 F4 - - .',
          '. F4 A4 D5 - - C5 A4',
          'E5 - C5 A4 F#4 - A4 C5',
          'Bb4 - - - - - A4 G4',
          'F4 - - G4 E4 - G4 C5',
        ],
        drums: ['*', '*', '*', '*', '*', '*', '*', 'fill'],
      },
      B: {
        chords: ['Bbmaj7', 'C/Bb', 'Am7', 'Dm7', 'Gm7', 'Am7 Dm7', 'Bbmaj7', 'C7sus4 C7'],
        lead: [
          'D5 - - F5 - - C5 D5',
          'E5 - - G5 - - D5 C5',
          'C5 - - A4 C5 - E5 -',
          'D5 - - - - . A4 C5',
          'Bb4 - - D5 - - F5 -',
          'E5 - - C5 F5 - E5 D5',
          'D5 - - - C5 - A4 -',
          'F4 - - G4 E4 - - G4',
        ],
        drums: ['*', '*', '*', '*', '*', '*', '*', 'fill'],
      },
    },
    form: [
      { section: 'A', play: ['lead', 'comp', 'bass', 'drums'] },
      { section: 'B', play: ['lead', 'comp', 'bass', 'drums'] },
      {
        section: 'A',
        play: ['lead', 'arp', 'bass', 'drums'],
        leadInst: 'leadSoft',
        drums: 'light',
      },
      { section: 'B', play: ['lead', 'comp', 'arp', 'bass', 'drums'] },
    ],
  },

  /**
   * nightLoop — 야근 모드. A 단조(에올리안), 68 BPM, 아주 가벼운 셔플. 32마디 = 112.9초 반복.
   *
   * 화성
   *  A(8): Am9 | Fmaj7 | Dm9 | Em7 | Am9 | Fmaj7 | Dm9 | E7sus4 E7
   *        — i–VI–iv–v 의 느린 흐름. 마지막 마디만 화성단음계 E7(G#)로 '이끎음'을 세워 다음 첫 음 A 로 끌어당긴다.
   *  B(8): Fmaj7 | G6 | Em7 | Am7 | Dm7 | G | Cmaj7 Fmaj7 | Bm7♭5 E7
   *        — 나란한조(C 장조) 쪽 빛으로 잠깐 밝아졌다가 ii∅–V(Bm7♭5–E7)로 A 단조에 돌아온다. E7 → Am9 가 반복 이음매.
   * 선율
   *  2분·4분음 위주(마디당 2~4음), A4–F5 안. 8마디와 16마디가 모두 'B–A–G#' 으로 끝나 다음 마디 첫 음 A4 로 반음 해결.
   *  A 는 1·5마디 E5, B 는 13마디 F5 가 정점.
   * 타악기: 약한 킥(1박) + 낮은 나무 블록(700Hz) 두 번 — 2박에 한 번, 4박 뒷박(엇박)에 한 번 둬서 시계 초침처럼 고르게 째깍이지 않는다.
   *  A′ 는 타악기를 거의 빼고(킥 한 번만) 숨을 고른다. 예전 1250Hz '틱'은 야근의 시간 압박을 떠올리게 해 바꿨다.
   * 배치: A(선율+패드) → B(+분산화음) → A′(선율 쉬고 분산화음·패드만, 타악기 거의 없음 — 숨 고르기) → B′(선율 한 옥타브 아래)
   */
  nightLoop: {
    title: '야근의 호봉 (밤)',
    notes: 'A 단조 68BPM, 32마디(A-B-A′-B′). i–VI–iv–v + 끝마디 E7 이끎음. 낮은 나무 블록 엇박.',
    bpm: 68,
    swing: 0.05,
    loop: true,
    gain: 0.83,
    echo: { beats: 0.75, feedback: 0.35, mix: 0.4, lp: 1500 },
    instruments: {
      lead: {
        wave: 'triangle',
        vol: 0.55,
        attack: 0.02,
        decay: 0.7,
        sustain: 0.6,
        release: 0.3,
        vib: { rate: 4.5, depth: 9, delay: 0.3 },
        echo: 0.45,
        gate: 0.95,
      },
      leadLow: {
        wave: 'triangle',
        vol: 0.62,
        shift: -12,
        attack: 0.025,
        decay: 0.7,
        sustain: 0.65,
        release: 0.3,
        vib: { rate: 4.5, depth: 8, delay: 0.3 },
        echo: 0.4,
        gate: 0.95,
      },
      pad: {
        wave: 'square',
        vol: 0.05,
        attack: 0.45,
        decay: 1.5,
        sustain: 0.7,
        release: 0.6,
        lp: 750,
        detune: 7,
        gate: 1,
      },
      arp: {
        wave: 'triangle',
        vol: 0.15,
        attack: 0.004,
        decay: 0.25,
        sustain: 0.2,
        release: 0.15,
        shift: 12,
        pan: 0.3,
        echo: 0.55,
        gate: 0.6,
      },
      bass: { wave: 'triangle', vol: 0.38, attack: 0.02, release: 0.2, lp: 900, gate: 0.95 },
      drums: { wave: 'noise', vol: 0.4 },
    },
    bass: 'R - - - R - 5 -',
    arp: '1 2 3 4 5 4 3 2',
    drums: {
      soft: { k: 'x.........o.....', w: '....o.........o.' },
      turn: { k: 'x.........o.....', w: '....o.....o...o.' },
      breath: { k: 'o...............' },
    },
    defaultDrums: 'soft',
    sections: {
      A: {
        chords: ['Am9', 'Fmaj7', 'Dm9', 'Em7', 'Am9', 'Fmaj7', 'Dm9', 'E7sus4 E7'],
        lead: [
          'A4 - - B4 C5 - E5 -',
          'C5 - - - - - . .',
          '. . A4 - C5 - D5 E5',
          'D5 - - - B4 - - .',
          '. . E5 - - - G5 E5',
          'E5 - - - C5 - - .',
          'D5 - - C5 A4 - - .',
          'B4 - A4 - G#4 - - .',
        ],
        drums: ['*', '*', '*', '*', '*', '*', '*', 'turn'],
      },
      B: {
        chords: ['Fmaj7', 'G6', 'Em7', 'Am7', 'Dm7', 'G', 'Cmaj7 Fmaj7', 'Bm7b5 E7'],
        lead: [
          'A4 - - C5 - - E5 -',
          'D5 - - - - - B4 D5',
          'E5 - - - - . D5 B4',
          'C5 - - - A4 - - .',
          'A4 - D5 - F5 - - E5',
          'D5 - - - - - B4 G4',
          'G4 - C5 - A4 - - C5',
          'B4 - - A4 G#4 - - .',
        ],
        drums: ['*', '*', '*', '*', '*', '*', '*', 'turn'],
      },
    },
    form: [
      { section: 'A', play: ['lead', 'pad', 'bass', 'drums'] },
      { section: 'B', play: ['lead', 'pad', 'arp', 'bass', 'drums'] },
      { section: 'A', play: ['pad', 'arp', 'bass', 'drums'], drums: 'breath' },
      { section: 'B', play: ['lead', 'pad', 'arp', 'bass', 'drums'], leadInst: 'leadLow' },
    ],
  },

  /**
   * celebrate — 축하 짤막한 곡(반복 안 함). F 장조, 144 BPM, 3마디 + 2박 끝맺음 ≈ 5.8초(+울림).
   * F 장조로 둔 까닭: 낮 곡(F 장조)과 조가 같고, 밤 곡(A 단조)과도 쓰는 음이 겹치게(C D E F G A) 화음을
   * B♭ 없이 그 여섯 음만으로 짰다 — 덕킹된 배경음악 위에 얹혀도 반음 부딪힘이 없다.
   *
   * 화성: F | Am7 Dm7 | Csus4 C | F(2박) — I–iii–vi–V(sus4→3)–I. 4도권으로 내려와 걸림음 해결로 마친다.
   * 선율(새로 씀):
   *  1마디 점8분+16분 짝으로 5–6 · 1–2 를 디딤돌처럼 오르고(C5.D5 F5.G5) A5(3음)에 한 박, F5(근음)로 내려앉는다.
   *   — 잘 알려진 게임 클리어 팡파르의 '셋잇단 분산화음으로 솟아 5음을 끌고 3음으로 내려오는' 꼴을 일부러 피했다
   *     (셋잇단 없음, 점리듬 계단 진행, 꼭대기 뒤 3→1).
   *  2마디 Am7 을 G5–E5–C5 로 펼쳐 내려오고 Dm7 의 F5–D5 로 대답.
   *  3마디 Csus4 위 F5 를 두 박 끌다가 C 의 E5 로 해결(걸림음 4→3), G5 로 한 걸음.
   *  4마디 A5(I 의 3음)로 올라 밝게 끝. 최대 도약 완전4도.
   */
  celebrate: {
    title: '축하해 호봉아',
    notes: 'F 장조 144BPM, 3마디+2박. I–iii–vi–Vsus4–V–I, 점리듬으로 오르고 마지막 G5→A5.',
    bpm: 144,
    swing: 0,
    loop: false,
    lastBarBeats: 2,
    /** 효과음 버스 기준(실제 재생 경로). 배경음악 버스로 낼 때는 엔진이 버스 상한(LEVEL) 차이만큼 보정 */
    gain: 0.66,
    echo: { beats: 0.5, feedback: 0.25, mix: 0.3, lp: 2000 },
    instruments: {
      lead: {
        wave: 'pulse25',
        vol: 0.34,
        attack: 0.006,
        decay: 0.3,
        sustain: 0.7,
        release: 0.35,
        lp: 2400,
        vib: { rate: 6, depth: 10, delay: 0.15 },
        echo: 0.3,
        gate: 0.9,
      },
      comp: {
        wave: 'square',
        vol: 0.08,
        attack: 0.006,
        decay: 0.25,
        sustain: 0.5,
        release: 0.4,
        lp: 1400,
        gate: 0.8,
        echo: 0.2,
      },
      bass: { wave: 'triangle', vol: 0.42, attack: 0.005, release: 0.3, gate: 0.8 },
      drums: { wave: 'noise', vol: 0.5 },
    },
    comp: 'X - x - X - x -',
    bass: 'R - 5 - R - 5 -',
    drums: {
      run: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      roll: { k: 'x.......x.......', s: '....x.......x.xx', h: 'x.x.x.x.x.x.....' },
      end: { k: 'x...............', h: 'x...............' },
    },
    defaultDrums: 'run',
    sections: {
      main: {
        chords: ['F', 'Am7 Dm7', 'Csus4 C'],
        lead: [
          'C5 - - D5 F5 - - G5 A5 - - - F5 - - -',
          'G5 - E5 C5 F5 - D5 -',
          'F5 - - - E5 - G5 -',
        ],
        drums: ['*', '*', 'roll'],
      },
      end: {
        chords: ['F'],
        lead: ['A5 - - - . . . .'],
        comp: 'X - - - - - - -',
        bass: 'R - - - - - - -',
        drums: ['end'],
      },
    },
    form: [
      { section: 'main', play: ['lead', 'comp', 'bass', 'drums'] },
      { section: 'end', play: ['lead', 'comp', 'bass', 'drums'] },
    ],
  },
} satisfies Record<string, Song>;
