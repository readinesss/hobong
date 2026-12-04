import { describe, expect, it } from 'vitest';
import { answerContext } from '../../src/lib/onboarding/answer-context.ts';
import { TALK } from '../../src/lib/talk.ts';

const base = {
  promoted: false,
  hasPrior: false,
  atMax: false,
  hasSeries: false,
  paydayCustom: false,
};

describe('첫 만남의 맥락별 맞장구', () => {
  it('승진 여부와 군 복무 입력 여부를 구분한다', () => {
    expect(answerContext('rank', base)).toBe('rankFirst');
    expect(answerContext('rank', { ...base, promoted: true })).toBe('rankPromoted');
    expect(answerContext('military', base)).toBe('militaryNone');
    expect(answerContext('military', { ...base, hasPrior: true })).toBe('militaryRecorded');
  });

  it('호봉과 이전 경력, 소품, 월급날 선택을 구분한다', () => {
    expect(answerContext('step', { ...base, hasPrior: true })).toBe('stepWithPrior');
    expect(answerContext('step', { ...base, atMax: true })).toBe('stepMax');
    expect(answerContext('step', base)).toBeNull();
    expect(answerContext('series', base)).toBeNull();
    expect(answerContext('series', { ...base, hasSeries: true })).toBe('seriesChosen');
    expect(answerContext('prop', base)).toBe('propChosen');
    expect(answerContext('payday', base)).toBe('paydayDefault');
    expect(answerContext('payday', { ...base, paydayCustom: true })).toBe('paydayCustom');
  });

  it('생년월일과 임용일은 기존 개인정보 보호 대사를 유지한다', () => {
    expect(answerContext('birthDate', base)).toBeNull();
    expect(answerContext('hireDate', base)).toBeNull();
    expect(answerContext('nickname', base)).toBeNull();
  });

  it('새 대사는 개인 수치나 자리표시자 없이 해요체로 답한다', () => {
    for (const variants of Object.values(TALK.answerContext)) {
      expect(variants.length).toBeGreaterThanOrEqual(2);
      for (const line of variants) {
        expect(line).not.toMatch(/\d|\{|금이|흔들|갸웃|콩콩|폴짝|까딱/);
        expect(line).toMatch(/요[.!?]?$/);
      }
    }
  });
});
