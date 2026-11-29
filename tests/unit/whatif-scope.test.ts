/**
 * '만약에' 비교(#42)는 저장하지 않고, 생애 봉급 창 밖(카드·결산·공유·탭 제목·임용정보 패키지)으로 나가지 않는다.
 * 값이 저장되지 않는다는 것은 e2e(whatif.spec.ts)가 저장본을 견줘 보고, 여기서는 코드가 닿는 곳 자체를 묶어 둔다.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  WHATIF_INTRO,
  beyondPromotedRankLimit,
  checkPromoteMonth,
  countDiff,
  minServiceHint,
  pathLine,
  promoteClosedNote,
  promoteHint,
  promotedRetirementNote,
  retireHint,
  spokenWhatIf,
  stepChange,
  whatIfAssumptions,
  whatIfNotice,
} from '../../src/lib/app/whatif-copy.ts';

const ROOT = process.cwd();

function sourceFiles(dir = join(ROOT, 'src')): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== 'assets') out.push(...sourceFiles(path));
    } else if (/\.(ts|svelte)$/.test(name) && !name.endsWith('.test.ts')) out.push(path);
  }
  return out;
}
const sources = sourceFiles().map((path) => ({
  path: relative(ROOT, path).replaceAll('\\', '/'),
  text: readFileSync(path, 'utf8'),
}));
const read = (path: string) => sources.find((f) => f.path === path)?.text ?? '';

const WHATIF_FILES = [
  'src/lib/calc/whatif.ts',
  'src/lib/app/whatif-copy.ts',
  'src/screens/home/WhatIfDialog.svelte',
];

describe('만약에 비교는 생애 봉급 창 안에만 있다', () => {
  it('만약에 계산·문구·대화상자를 부르는 곳은 생애 봉급 창뿐이다', () => {
    const readers = sources
      .filter((f) => /whatif|WhatIf/.test(f.text))
      .map((f) => f.path)
      .sort();
    expect(readers).toEqual([...WHATIF_FILES, 'src/screens/home/LifetimeWindow.svelte'].sort());
  });

  it('저장소에 쓰지 않는다(상태·저장 모듈을 부르지 않는다)', () => {
    for (const path of WHATIF_FILES) {
      const text = read(path);
      expect(text, path).not.toBe('');
      expect(text, path).not.toMatch(/localStorage|sessionStorage|indexedDB/);
      expect(text, path).not.toMatch(/state\.svelte|from '.*\/store\//);
      expect(text, path).not.toMatch(/\bapp\.\w+\(/);
    }
    // 대화상자의 고른 달은 컴포넌트 상태다($state). 창은 열고 닫는 표시만 가진다
    expect(read('src/screens/home/WhatIfDialog.svelte')).toMatch(/let promote = \$state\(''\)/);
  });

  it('카드·결산·공유·탭 제목·패키지를 만드는 파일은 만약에를 모른다', () => {
    const outward = [
      'src/lib/card/render.ts',
      'src/lib/card/recap.ts',
      'src/screens/CardMaker.svelte',
      'src/screens/card/RecapOptions.svelte',
      'src/lib/app/share.ts',
      'src/screens/share/ShareNote.svelte',
      'src/lib/app/package.ts',
      'src/App.svelte',
      'src/screens/Welcome.svelte',
      'src/screens/onboarding/Talk.svelte',
    ];
    for (const path of outward) {
      const text = read(path);
      expect(text, path).not.toBe('');
      expect(text, path).not.toMatch(/만약에|whatif|WhatIf/);
    }
  });
});

describe('만약에 비교의 문구', () => {
  const copy = read('src/lib/app/whatif-copy.ts') + read('src/screens/home/WhatIfDialog.svelte');
  it('좋다·나쁘다를 매기지 않고, 봉급을 소득·연봉이라 부르지 않는다', () => {
    expect(copy).not.toMatch(/이득|손해|유리|불리|이익|손실|아쉽|좋아요|추천|해야 해요|승진해야/);
    expect(copy).not.toMatch(/소득|연봉|수입/);
  });
  it('추정치·실수령액 아님·앞으로의 봉급표는 지금 표 그대로를 밝힌다', () => {
    const n = whatIfNotice(2026);
    expect(n).toContain('추정치');
    expect(n).toContain('실수령액');
    expect(n).toContain('2026년 표');
    expect(n).toContain('그대로');
    expect(WHATIF_INTRO).toContain('저장하지 않아요');
  });
  it('해요체다(합쇼체를 섞지 않는다)', () => {
    expect(copy).not.toMatch(/니다[.!?\s<'"`]/);
  });
  it('조사를 받침에 따라 고른다', () => {
    const range = { noun: '직급', minMonth: '2026-12', maxMonth: '2056-06' };
    expect(promoteHint({ ...range, toRankLabel: '8급' })).toMatch(/^8급으로 /);
    expect(promoteHint({ ...range, toRankLabel: '경위' })).toMatch(/^경위로 /);
    expect(promoteHint({ ...range, toRankLabel: null })).toMatch(/^한 직급 위로 /);
    expect(promoteClosedNote('noRank', '계급')).toContain('계급을 고르면');
    expect(promoteClosedNote('noRank', '직급')).toContain('직급을 고르면');
    expect(promoteClosedNote('top', '직무등급')).toContain('직무등급이 없어');
    expect(promoteClosedNote('top', '직급')).toContain('직급이 없어');
    expect(promoteClosedNote('rules', '', true)).toContain('해당하지 않아');
    expect(promoteClosedNote('rules', '', false)).toContain('확인하지 못해');
  });
  it('숫자 글: 부호·차이 없음·호봉 바뀜·경로 한 줄', () => {
    expect(countDiff(0)).toBe('차이 없음');
    expect(countDiff(12)).toBe('+12번');
    expect(countDiff(-1066)).toBe('−1,066번');
    expect(stepChange({ rank: '9급', step: 6 }, { rank: '8급', step: 5 })).toBe(
      '9급 6호봉 → 8급 5호봉',
    );
    expect(stepChange({ rank: null, step: 6 }, { rank: null, step: 5 })).toBe('6호봉 → 5호봉');
    expect(pathLine({ end: '2056-06-30', promotion: null, noun: '직급' })).toBe(
      '2056년 6월 30일까지 · 승진 없이',
    );
    expect(
      pathLine({
        end: '2056-06-30',
        promotion: { month: '2027-01', toRankLabel: null },
        noun: '계급',
      }),
    ).toBe('2056년 6월 30일까지 · 2027년 1월에 한 계급 위 승진');
    expect(checkPromoteMonth('', { minMonth: '2026-12', maxMonth: '2056-06' })).toBeNull();
    expect(checkPromoteMonth('2026-11', { minMonth: '2026-12', maxMonth: '2056-06' })).toBe(
      '2026년 12월부터 고를 수 있어요.',
    );
    expect(checkPromoteMonth('2056-07', { minMonth: '2026-12', maxMonth: '2056-06' })).toBe(
      '퇴직하는 달(2056년 6월)까지만 고를 수 있어요.',
    );
    expect(minServiceHint(12, '2027-06-15', '직급')).toBe(
      '지금 직급의 승진소요최저연수(1년)를 채우는 날이 2027년 6월 15일이에요.',
    );
    expect(minServiceHint(18, '2027-06-15', '계급')).toContain('(18개월)');
    expect(retireHint('2056-06-30')).toContain('2056년 6월 30일까지');
    expect(
      promotedRetirementNote({
        baseEnd: '2034-06-30',
        altEnd: '2039-06-30',
        toRankLabel: '총경',
        noun: '계급',
      }),
    ).toContain('총경의 계급정년');
    expect(beyondPromotedRankLimit('2039-06-30')).not.toMatch(/승진해야/);
    expect(
      whatIfAssumptions({
        promotedFromMaxStep: true,
        promotionCite: '공무원보수규정 제11조제1항·제2항, 별표 28 가목',
        promotionNote: '설명',
      }),
    ).toHaveLength(6);
    // 승진을 고르지 않았으면 승진 이야기를 하지 않는다
    expect(
      whatIfAssumptions({
        promotedFromMaxStep: false,
        promotionCite: null,
        promotionNote: null,
      }).join(' '),
    ).not.toContain('승진 후 호봉');
  });
  it('금액 가리기 중의 낭독에는 금액이 없다', () => {
    const masked = spokenWhatIf({
      masked: true,
      totalDiff: 1,
      totalDiffText: '약 +1억 원',
      paydaysDiff: -3,
    });
    expect(masked).not.toMatch(/원|억|\d만/);
    expect(masked).toContain('−3번이에요');
    expect(spokenWhatIf({ masked: false, totalDiff: 0, totalDiffText: '', paydaysDiff: 0 })).toBe(
      '만약에 경로를 다시 셈했어요. 봉급 합계는 차이가 없고, 남은 월급날은 차이가 없어요.',
    );
  });
});
