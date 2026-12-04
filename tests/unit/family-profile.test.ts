import { describe, expect, it } from 'vitest';
import { changeNest, newNest, readNest } from '../../src/lib/character/nest.ts';
import {
  familyAxes,
  readFamilyProfiles,
  mergeFamilyProfiles,
  mainPlayStyle,
} from '../../src/lib/character/family-profile.ts';
const id = 'a'.repeat(32);
function family() {
  let nest = changeNest(newNest(), { kind: 'lay', theme: 'leaf', inherited: 'calm', id });
  nest = changeNest(changeNest(nest, { kind: 'warm' }), { kind: 'warm' });
  return changeNest(nest, { kind: 'hatch' });
}
describe('개체별 가족 생활', () => {
  it('이름과 홈 배치 및 하루 한 번의 교감을 복원한다', () => {
    let nest = family();
    nest = changeNest(nest, { kind: 'familyName', id, name: '솜이' });
    nest = changeNest(nest, { kind: 'featureChild', id });
    nest = changeNest(nest, { kind: 'familyCare', id, day: '2026-12-04', action: 'play' });
    expect(changeNest(nest, { kind: 'familyCare', id, day: '2026-12-04', action: 'learn' })).toBe(
      nest,
    );
    expect(readNest(JSON.parse(JSON.stringify(nest)))).toEqual(nest);
    expect(nest.familyProfiles?.[id]?.memories).toHaveLength(1);
  });
  it('세 번의 놀이로 네 축의 성향을 발견하며 미래 기록을 제외한다', () => {
    const profile = {
      name: '',
      memories: [
        { day: '2026-12-01', action: 'play' as const },
        { day: '2026-12-02', action: 'play' as const },
        { day: '2026-12-03', action: 'play' as const },
      ],
    };
    expect(familyAxes(profile, '2026-12-02').style).toBeNull();
    expect(familyAxes(profile, '2026-12-03').count).toBe(3);
    expect(familyAxes(profile, '2026-12-03').scores).toEqual([6, 3, 0, -6]);
    expect(familyAxes({ ...profile, style: 'INTJ' }, '2026-12-03').style).toBe('ENTP');
  });
  it('주인공의 놀이 성향은 연동을 켠 경우에만 변한다', () => {
    const memories = ['2026-12-01', '2026-12-02', '2026-12-03'].map((day) => ({
      day,
      action: 'play' as const,
    }));
    expect(mainPlayStyle('INTJ', false, memories, '2026-12-04')).toBe('INTJ');
    expect(mainPlayStyle('INTJ', true, memories, '2026-12-04')).toBe('ENTP');
    expect(mainPlayStyle(undefined, true, memories, '2026-12-04')).toBeUndefined();
  });
  it('없는 개체와 충돌하는 이름을 거부한다', () => {
    const nest = family();
    expect(
      readFamilyProfiles({ bad: { name: '솜이', memories: [] } }, nest.lineage ?? []),
    ).toBeNull();
    expect(
      mergeFamilyProfiles(
        { [id]: { name: '솜이', memories: [] } },
        { [id]: { name: '다른 이름', memories: [] } },
      ),
    ).toBeNull();
  });
});
