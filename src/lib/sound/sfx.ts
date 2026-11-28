/**
 * 효과음 데이터. 코드 없이 음 목록만 둔다(sound.ts 가 합성).
 * - 시간은 초. 대부분 0.5초 안에 끝난다. 큰 사건(hatch·badge)은 1초 안, promotion 팡파르만 2초 안팎.
 * - 기본음은 1.6kHz 아래에 두고 사각파는 저역 통과로 다듬어 4kHz 위 쇳소리를 막는다.
 * - gain 은 analyze.mjs 의 순간 라우드니스(LUFS-M 최대)로 효과음끼리 맞춘 값이다.
 * - 음높이는 낮 곡(F 장조)과 밤 곡(A 단조)이 함께 쓰는 여섯 음 C D E F G A 안에서만 고른다.
 *   배경음악 위에 겹쳐도 반음으로 부딪치지 않는다(variant 로 옮긴 음, 미끄러짐의 시작·끝 음 포함 — 단위 테스트가 확인).
 * - 잘 알려진 게임 효과음(동전 B5→E6, 1UP, 아이템 획득, 레벨 업, 승리 팡파르)의 음 모양은 피했다.
 */
import type { SfxDef } from './engine.ts';

export const SFX = {
  /** 누름: 아주 짧은 부드러운 '톡'. 위에서 살짝 내려오는 사각파 */
  tap: {
    desc: '누름 — 짧고 둥근 톡',
    gain: 2.95,
    minGap: 0.03,
    tones: [
      {
        at: 0,
        dur: 0.018,
        wave: 'pulse25',
        note: 'G5',
        to: 'D5',
        slide: 0.03,
        vol: 0.5,
        attack: 0.002,
        release: 0.035,
        lp: 2200,
      },
    ],
  },

  /** 켜기: 4도 위로 두 걸음(C5→F5) */
  toggleOn: {
    desc: '켜기 — 위로 올라가는 두 음',
    gain: 1.16,
    tones: [
      { at: 0, dur: 0.035, wave: 'pulse25', note: 'C5', vol: 0.45, release: 0.02, lp: 2400 },
      { at: 0.05, dur: 0.06, wave: 'pulse25', note: 'F5', vol: 0.45, release: 0.06, lp: 2400 },
    ],
  },

  /** 끄기: 켜기의 거울(F5→C5), 조금 낮고 둥글게 */
  toggleOff: {
    desc: '끄기 — 아래로 내려오는 두 음',
    gain: 0.92,
    tones: [
      { at: 0, dur: 0.035, wave: 'pulse25', note: 'F5', vol: 0.4, release: 0.02, lp: 2000 },
      { at: 0.05, dur: 0.06, wave: 'triangle', note: 'C5', vol: 0.55, release: 0.06 },
    ],
  },

  /** 저장·완료: 장3화음 상승(C-E-G) 후 옥타브 C 가 살짝 울림 */
  save: {
    desc: '저장 — 도·미·솔·도 짧은 상승',
    gain: 0.87,
    echo: 0.15,
    tones: [
      { at: 0, dur: 0.04, wave: 'pulse25', note: 'C5', vol: 0.4, release: 0.03, lp: 2400 },
      { at: 0.055, dur: 0.04, wave: 'pulse25', note: 'E5', vol: 0.4, release: 0.03, lp: 2400 },
      { at: 0.11, dur: 0.04, wave: 'pulse25', note: 'G5', vol: 0.4, release: 0.03, lp: 2400 },
      {
        at: 0.165,
        dur: 0.05,
        wave: 'square',
        note: 'C6',
        vol: 0.38,
        decay: 0.15,
        sustain: 0.3,
        release: 0.11,
        lp: 2600,
      },
      {
        at: 0.165,
        dur: 0.05,
        wave: 'triangle',
        note: 'C5',
        vol: 0.4,
        decay: 0.15,
        sustain: 0.3,
        release: 0.11,
      },
    ],
  },

  /**
   * 부드러운 오류: 삼각파 두 음이 장3도 아래로 살며시 내려앉는다('음-음', 고개를 갸웃).
   * 음을 휘거나 떨지 않는다(내려가며 휘는 소리는 '뿌우웅' 놀리는 트롬본처럼 들린다).
   * 아래 F3 는 두 번째 음 F4 와 옥타브 — 협화음으로 끝나 뒷맛이 깔끔하다.
   */
  error: {
    desc: '오류 — 낮은 삼각파 두 음(A4→F4), 휘지 않고 부드럽게',
    gain: 0.47,
    minGap: 0.25,
    tones: [
      { at: 0, dur: 0.09, wave: 'triangle', note: 'A4', vol: 0.7, attack: 0.012, release: 0.05 },
      { at: 0.14, dur: 0.15, wave: 'triangle', note: 'F4', vol: 0.7, attack: 0.012, release: 0.12 },
      {
        at: 0.14,
        dur: 0.15,
        wave: 'pulse25',
        note: 'F3',
        vol: 0.16,
        attack: 0.012,
        release: 0.12,
        lp: 900,
      },
    ],
  },

  /**
   * 알 반응: '뽀잉' 5도 위로 휘었다 제자리로 돌아오는 삼각파 + 작은 톡.
   * variant 로 칸마다 음높이를 바꾼다. 칸 음과 그 5도 위가 모두 C D E F G A 안에 들도록
   * C5·D5·F5·G5·A5·A4·G4·F4 여덟 자리(한 옥타브 안 — 칸마다 밝기·크기가 고르다).
   * 연타하면 한 번마다 2dB 씩 작아진다(최대 6dB) — 알을 마구 두드려도 사무실에서 거슬리지 않게.
   */
  eggReact: {
    desc: '알 반응 — 통통 튀는 휨. 칸마다 음높이 다름, 연타하면 작아짐',
    gain: 0.91,
    minGap: 0.11,
    streak: { window: 0.45, stepDb: 2, maxDb: 6 },
    variants: [0, 2, 5, 7, 9, -3, -5, -7],
    tones: [
      {
        at: 0,
        dur: 0.05,
        wave: 'triangle',
        note: 'C5',
        to: 'G5',
        slide: 0.05,
        vol: 0.6,
        release: 0.01,
      },
      {
        at: 0.06,
        dur: 0.07,
        wave: 'triangle',
        note: 'G5',
        to: 'C5',
        slide: 0.07,
        vol: 0.55,
        release: 0.06,
      },
      { at: 0, dur: 0.01, wave: 'noise', vol: 0.18, bp: 1800, q: 1.5, release: 0.02 },
    ],
  },

  /** 금 가는 소리: 대역 노이즈 '딱·딱딱' 세 번 + 낮은 쿵 */
  eggCrack: {
    desc: '알 금 — 딱·딱딱 껍질 소리',
    gain: 2.4,
    minGap: 0.1,
    tones: [
      { at: 0, dur: 0.012, wave: 'noise', vol: 0.8, bp: 1400, q: 2.5, release: 0.03 },
      { at: 0, dur: 0.03, wave: 'triangle', note: 'D3', to: 'A2', vol: 0.5, release: 0.05 },
      { at: 0.07, dur: 0.01, wave: 'noise', vol: 0.6, bp: 2100, q: 3, release: 0.025 },
      { at: 0.115, dur: 0.014, wave: 'noise', vol: 0.75, bp: 1700, q: 2.5, release: 0.04 },
      {
        at: 0.115,
        dur: 0.02,
        wave: 'pulse12',
        note: 'E5',
        to: 'C5',
        vol: 0.15,
        release: 0.04,
        lp: 2000,
      },
    ],
  },

  /** 부화: F 장조 9화음을 빠르게 오르는 반짝 아르페지오 → 맨 위에서 화음이 함께 울림 */
  hatch: {
    desc: '부화 — 반짝이는 상승 아르페지오 + 화음(0.9초)',
    gain: 0.91,
    echo: 0.35,
    minGap: 0.5,
    tones: [
      { at: 0.0, dur: 0.035, wave: 'pulse25', note: 'F4', vol: 0.35, release: 0.03, lp: 2400 },
      { at: 0.045, dur: 0.035, wave: 'pulse25', note: 'A4', vol: 0.35, release: 0.03, lp: 2400 },
      { at: 0.09, dur: 0.035, wave: 'pulse25', note: 'C5', vol: 0.35, release: 0.03, lp: 2400 },
      { at: 0.135, dur: 0.035, wave: 'pulse25', note: 'E5', vol: 0.35, release: 0.03, lp: 2400 },
      { at: 0.18, dur: 0.035, wave: 'pulse25', note: 'G5', vol: 0.35, release: 0.03, lp: 2400 },
      { at: 0.225, dur: 0.035, wave: 'pulse25', note: 'A5', vol: 0.35, release: 0.03, lp: 2400 },
      // 화음 F-A-C-E(maj7) + 꼭대기 반짝(C6)
      {
        at: 0.28,
        dur: 0.18,
        wave: 'triangle',
        note: 'F4',
        vol: 0.4,
        decay: 0.4,
        sustain: 0.4,
        release: 0.3,
      },
      {
        at: 0.28,
        dur: 0.18,
        wave: 'square',
        note: 'A4',
        vol: 0.16,
        decay: 0.4,
        sustain: 0.4,
        release: 0.3,
        lp: 1800,
      },
      {
        at: 0.28,
        dur: 0.18,
        wave: 'square',
        note: 'C5',
        vol: 0.16,
        decay: 0.4,
        sustain: 0.4,
        release: 0.3,
        lp: 1800,
      },
      {
        at: 0.28,
        dur: 0.18,
        wave: 'square',
        note: 'E5',
        vol: 0.14,
        decay: 0.4,
        sustain: 0.4,
        release: 0.3,
        lp: 1800,
      },
      {
        at: 0.28,
        dur: 0.12,
        wave: 'triangle',
        note: 'C6',
        vol: 0.32,
        decay: 0.2,
        sustain: 0.2,
        release: 0.25,
        vib: { rate: 7, depth: 12, delay: 0.05 },
      },
    ],
  },

  /** 호봉 오름: 동전처럼 짧게 튀고 계단을 오른다(C5→G5→C6, 5도·4도). 끝음 아래 E5 가 장3화음을 채우며 살짝 울림 */
  stepUp: {
    desc: '호봉 오름 — 동전 반짝 + 세 계단 상승',
    gain: 1.66,
    echo: 0.12,
    tones: [
      { at: 0, dur: 0.035, wave: 'pulse12', note: 'C5', vol: 0.4, release: 0.015, lp: 2600 },
      { at: 0.045, dur: 0.035, wave: 'pulse12', note: 'G5', vol: 0.4, release: 0.015, lp: 2600 },
      {
        at: 0.09,
        dur: 0.06,
        wave: 'pulse25',
        note: 'C6',
        vol: 0.36,
        decay: 0.15,
        sustain: 0.25,
        release: 0.14,
        lp: 2800,
      },
      {
        at: 0.09,
        dur: 0.06,
        wave: 'triangle',
        note: 'E5',
        vol: 0.3,
        decay: 0.15,
        sustain: 0.25,
        release: 0.14,
      },
    ],
  },

  /**
   * 승진 진화 팡파르(약 1.9초, F 장조).
   * 잇단 꾸밈 C-D-E → F(길게, I) — D(ii) 로 한 번 가라앉았다가 E·G(V) 로 다시 올라
   * → A5(I 의 3음, 가장 높은 곳, 비브라토)에 내려앉는다.
   * 화성: F – Dm – C – F (I–ii–V–I). B♭ 없이 C D E F G A 만 써서 밤 곡(A 단조) 위에서도 부딪치지 않는다.
   * 베이스는 삼각파, 화음은 낮게 깐 사각파.
   */
  promotion: {
    desc: '승진 — 2초 남짓 팡파르(F 장조, I–ii–V–I)',
    gain: 0.6,
    echo: 0.3,
    minGap: 1.5,
    tones: [
      // 선율
      { at: 0.0, dur: 0.06, wave: 'pulse25', note: 'C5', vol: 0.38, release: 0.02, lp: 2400 },
      { at: 0.075, dur: 0.06, wave: 'pulse25', note: 'D5', vol: 0.38, release: 0.02, lp: 2400 },
      { at: 0.15, dur: 0.06, wave: 'pulse25', note: 'E5', vol: 0.38, release: 0.02, lp: 2400 },
      { at: 0.225, dur: 0.3, wave: 'pulse25', note: 'F5', vol: 0.42, release: 0.04, lp: 2400 },
      { at: 0.6, dur: 0.12, wave: 'pulse25', note: 'D5', vol: 0.42, release: 0.03, lp: 2400 },
      { at: 0.75, dur: 0.12, wave: 'pulse25', note: 'E5', vol: 0.42, release: 0.03, lp: 2400 },
      { at: 0.9, dur: 0.12, wave: 'pulse25', note: 'G5', vol: 0.4, release: 0.03, lp: 2400 },
      {
        at: 1.05,
        dur: 0.5,
        wave: 'pulse25',
        note: 'A5',
        vol: 0.42,
        decay: 0.6,
        sustain: 0.6,
        release: 0.3,
        lp: 2400,
        vib: { rate: 5.5, depth: 14, delay: 0.15 },
      },
      // 베이스(삼각파): F — D — C — F
      { at: 0.225, dur: 0.3, wave: 'triangle', note: 'F3', vol: 0.55, release: 0.05 },
      { at: 0.6, dur: 0.12, wave: 'triangle', note: 'D3', vol: 0.55, release: 0.03 },
      { at: 0.75, dur: 0.25, wave: 'triangle', note: 'C3', vol: 0.55, release: 0.03 },
      {
        at: 1.05,
        dur: 0.5,
        wave: 'triangle',
        note: 'F3',
        vol: 0.6,
        decay: 0.6,
        sustain: 0.5,
        release: 0.3,
      },
      // 화음(낮게 깐 사각파)
      { at: 0.225, dur: 0.3, wave: 'square', note: 'A4', vol: 0.12, release: 0.05, lp: 1500 },
      { at: 0.225, dur: 0.3, wave: 'square', note: 'C5', vol: 0.1, release: 0.05, lp: 1500 },
      { at: 0.6, dur: 0.12, wave: 'square', note: 'F4', vol: 0.12, release: 0.03, lp: 1500 },
      { at: 0.6, dur: 0.12, wave: 'square', note: 'A4', vol: 0.1, release: 0.03, lp: 1500 },
      { at: 0.75, dur: 0.25, wave: 'square', note: 'E4', vol: 0.12, release: 0.03, lp: 1500 },
      { at: 0.75, dur: 0.25, wave: 'square', note: 'G4', vol: 0.1, release: 0.03, lp: 1500 },
      {
        at: 1.05,
        dur: 0.5,
        wave: 'square',
        note: 'F4',
        vol: 0.12,
        decay: 0.6,
        sustain: 0.5,
        release: 0.3,
        lp: 1500,
      },
      {
        at: 1.05,
        dur: 0.5,
        wave: 'square',
        note: 'C5',
        vol: 0.1,
        decay: 0.6,
        sustain: 0.5,
        release: 0.3,
        lp: 1500,
      },
      // 끝 반짝(부드러운 셰이커 한 번)
      {
        at: 1.05,
        dur: 0.04,
        wave: 'noise',
        vol: 0.12,
        bp: 2600,
        q: 1.2,
        decay: 0.2,
        sustain: 0.2,
        release: 0.25,
      },
    ],
  },

  /** 월급날: 종(벨) 한 번 '딩' — 기본음 + 비화성 배음(2.76배)을 사인으로 */
  payday: {
    desc: '월급날 — 맑은 종 한 번(딩)',
    gain: 1.9,
    echo: 0.2,
    minGap: 0.4,
    tones: [
      { at: 0, dur: 0.01, wave: 'noise', vol: 0.12, bp: 2500, q: 2, release: 0.02 },
      {
        at: 0.005,
        dur: 0.02,
        wave: 'sine',
        note: 'A5',
        vol: 0.55,
        attack: 0.003,
        decay: 0.45,
        sustain: 0.02,
        release: 0.08,
      },
      {
        at: 0.005,
        dur: 0.02,
        wave: 'sine',
        note: 880 * 2.76,
        vol: 0.12,
        attack: 0.003,
        decay: 0.12,
        sustain: 0.02,
        release: 0.05,
      },
      {
        at: 0.005,
        dur: 0.02,
        wave: 'triangle',
        note: 'A4',
        vol: 0.3,
        attack: 0.003,
        decay: 0.4,
        sustain: 0.02,
        release: 0.08,
      },
    ],
  },

  /** 배지 획득: C-F-A 를 경쾌하게 → 꼭대기 C6 + 반짝 꼬리 F6 (F 장조, 낮 곡과 같은 조, 0.7초) */
  badge: {
    desc: '배지 — 짧은 징글(F 장3화음 + 꼭대기 반짝)',
    gain: 0.93,
    echo: 0.3,
    minGap: 0.4,
    tones: [
      { at: 0, dur: 0.05, wave: 'pulse25', note: 'C5', vol: 0.38, release: 0.02, lp: 2400 },
      { at: 0.07, dur: 0.05, wave: 'pulse25', note: 'F5', vol: 0.38, release: 0.02, lp: 2400 },
      { at: 0.14, dur: 0.05, wave: 'pulse25', note: 'A5', vol: 0.38, release: 0.02, lp: 2400 },
      {
        at: 0.21,
        dur: 0.12,
        wave: 'pulse25',
        note: 'C6',
        vol: 0.36,
        decay: 0.2,
        sustain: 0.4,
        release: 0.2,
        lp: 2600,
      },
      {
        at: 0.21,
        dur: 0.12,
        wave: 'triangle',
        note: 'F4',
        vol: 0.45,
        decay: 0.2,
        sustain: 0.4,
        release: 0.2,
      },
      {
        at: 0.21,
        dur: 0.12,
        wave: 'triangle',
        note: 'A4',
        vol: 0.3,
        decay: 0.2,
        sustain: 0.4,
        release: 0.2,
      },
      {
        at: 0.32,
        dur: 0.03,
        wave: 'sine',
        note: 'F6',
        vol: 0.2,
        decay: 0.12,
        sustain: 0.2,
        release: 0.15,
      },
    ],
  },

  /** 연가 기록: 느린 두 종소리(G5→D5, 완전4도 아래로) — 숨을 내쉬는 느낌. 아래는 G4 를 그대로 둬 빈 5도로 편안하게 */
  leaveRecorded: {
    desc: '연가 기록 — 편안한 두 음 차임',
    gain: 1.0,
    echo: 0.2,
    tones: [
      {
        at: 0,
        dur: 0.02,
        wave: 'sine',
        note: 'G5',
        vol: 0.45,
        attack: 0.008,
        decay: 0.3,
        sustain: 0.05,
        release: 0.12,
      },
      {
        at: 0,
        dur: 0.02,
        wave: 'triangle',
        note: 'G4',
        vol: 0.22,
        attack: 0.008,
        decay: 0.25,
        sustain: 0.05,
        release: 0.1,
      },
      {
        at: 0.14,
        dur: 0.02,
        wave: 'sine',
        note: 'D5',
        vol: 0.5,
        attack: 0.008,
        decay: 0.3,
        sustain: 0.05,
        release: 0.12,
      },
      {
        at: 0.14,
        dur: 0.02,
        wave: 'triangle',
        note: 'G4',
        vol: 0.22,
        attack: 0.008,
        decay: 0.25,
        sustain: 0.05,
        release: 0.1,
      },
    ],
  },

  /** 카드 저장: 셔터 '찰-칵'(노이즈 두 번) + 아주 작은 확인음 */
  cardSaved: {
    desc: '카드 저장 — 찰칵 + 작은 확인음',
    gain: 1.93,
    minGap: 0.3,
    tones: [
      { at: 0, dur: 0.008, wave: 'noise', vol: 0.65, bp: 2200, q: 1.8, release: 0.015 },
      { at: 0, dur: 0.012, wave: 'triangle', note: 'E3', to: 'A2', vol: 0.4, release: 0.02 },
      { at: 0.075, dur: 0.012, wave: 'noise', vol: 0.75, bp: 1500, q: 1.5, release: 0.025 },
      { at: 0.075, dur: 0.015, wave: 'triangle', note: 'C3', to: 'G2', vol: 0.45, release: 0.03 },
      {
        at: 0.17,
        dur: 0.05,
        wave: 'pulse25',
        note: 'E5',
        vol: 0.3,
        decay: 0.1,
        sustain: 0.3,
        release: 0.1,
        lp: 2200,
      },
    ],
  },

  /** 알림: 부드러운 두 음 '띵-동'(E5→A5 완전4도 상행). 맑은 사인 배음을 옥타브 위에 살짝 */
  notify: {
    desc: '알림 — 띵·동 두 음(완전4도 위로)',
    gain: 1.12,
    echo: 0.2,
    minGap: 0.4,
    tones: [
      {
        at: 0,
        dur: 0.03,
        wave: 'triangle',
        note: 'E5',
        vol: 0.55,
        attack: 0.004,
        decay: 0.15,
        sustain: 0.2,
        release: 0.08,
      },
      {
        at: 0,
        dur: 0.03,
        wave: 'sine',
        note: 'E6',
        vol: 0.12,
        attack: 0.004,
        decay: 0.08,
        sustain: 0.1,
        release: 0.05,
      },
      {
        at: 0.12,
        dur: 0.05,
        wave: 'triangle',
        note: 'A5',
        vol: 0.55,
        attack: 0.004,
        decay: 0.2,
        sustain: 0.2,
        release: 0.12,
      },
      {
        at: 0.12,
        dur: 0.05,
        wave: 'sine',
        note: 'A6',
        vol: 0.1,
        attack: 0.004,
        decay: 0.1,
        sustain: 0.1,
        release: 0.06,
      },
    ],
  },
} satisfies Record<string, SfxDef>;
