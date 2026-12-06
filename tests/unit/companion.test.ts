import { describe, expect, it } from 'vitest';
import { bond, emptyLife, emptyWork, recordWork } from '../../src/lib/character/life.ts';
import { newNest, changeNest } from '../../src/lib/character/nest.ts';
import { exceedsUtf8Limit } from '../../src/lib/store/utf8-limit.ts';
import {
  exportCompanion,
  inspectCompanion,
  mergeCompanion,
} from '../../src/lib/store/companion.ts';

describe('동반자 패키지', () => {
  it('빈 기기로 옮길 때 생활·알·도감·점수 보존', () => {
    const life = bond(emptyLife(), '2026-12-04', 'learn');
    const nest = {
      ...newNest(),
      collection: ['leaf' as const],
      egg: { theme: 'sun' as const, stage: 1 as const },
    };
    const raw = exportCompanion(life, { nest, gameBest: 42 });
    const incoming = inspectCompanion(raw);
    if (!incoming) throw new Error('invalid');
    expect(mergeCompanion(emptyLife(), {}, incoming)).toEqual(incoming);
  });
  it('추억 성격 설정을 복원하고 충돌 시 자동 덮어쓰지 않는다', () => {
    const nest = { ...newNest(), followMemory: true };
    const incoming = inspectCompanion(exportCompanion(emptyLife(), { nest }));
    if (!incoming) throw new Error('invalid');
    expect(mergeCompanion(emptyLife(), {}, incoming)?.prefs.nest?.followMemory).toBe(true);
    expect(mergeCompanion(emptyLife(), { nest: newNest() }, incoming)).toBeNull();
    const pack = JSON.parse(exportCompanion(emptyLife(), { nest }));
    pack.prefs.nest.followMemory = 'true';
    expect(inspectCompanion(JSON.stringify(pack))).toBeNull();
  });

  it('계승 도감을 복원·합집합하고 없는 기본 도감의 변형은 거부한다', () => {
    const local = { ...newNest(), collection: ['leaf' as const], traits: ['leaf:calm' as const] };
    const remote = { ...local, traits: ['leaf:curious' as const] };
    const incoming = inspectCompanion(exportCompanion(emptyLife(), { nest: remote }));
    if (!incoming) throw new Error('invalid');
    expect(mergeCompanion(emptyLife(), { nest: local }, incoming)?.prefs.nest?.traits).toEqual([
      'leaf:calm',
      'leaf:curious',
    ]);
    const pack = JSON.parse(exportCompanion(emptyLife(), { nest: remote }));
    pack.prefs.nest.traits = ['star:curious'];
    expect(inspectCompanion(JSON.stringify(pack))).toBeNull();
  });

  it('개체 계보를 복원하고 변조된 부모 관계를 거부한다', () => {
    let nest = changeNest(newNest(), {
      kind: 'lay',
      theme: 'sun',
      inherited: 'calm',
      id: 'a'.repeat(32),
    });
    nest = changeNest(changeNest(nest, { kind: 'warm' }), { kind: 'warm' });
    nest = changeNest(nest, { kind: 'hatch' });
    const raw = exportCompanion(emptyLife(), { nest });
    const incoming = inspectCompanion(raw);
    if (!incoming) throw new Error('invalid');
    expect(mergeCompanion(emptyLife(), {}, incoming)?.prefs.nest?.lineage).toEqual(nest.lineage);
    const pack = JSON.parse(raw);
    pack.prefs.nest.lineage[0].generation = 5;
    expect(inspectCompanion(JSON.stringify(pack))).toBeNull();
  });

  it('놀이 성향을 복원하고 서로 다른 선택은 자동 덮지 않는다', () => {
    const nest = { ...newNest(), playStyle: 'INTJ' as const };
    const incoming = inspectCompanion(exportCompanion(emptyLife(), { nest }));
    if (!incoming) throw new Error('invalid');
    expect(mergeCompanion(emptyLife(), {}, incoming)?.prefs.nest?.playStyle).toBe('INTJ');
    expect(
      mergeCompanion(emptyLife(), { nest: { ...nest, playStyle: 'ENFP' } }, incoming),
    ).toBeNull();
    const pack = JSON.parse(exportCompanion(emptyLife(), { nest }));
    pack.prefs.nest.playStyle = 'XXXX';
    expect(inspectCompanion(JSON.stringify(pack))).toBeNull();
  });

  it('가족 이름·교감·대표 배치를 복원하며 충돌하는 이름을 거부한다', () => {
    const id = 'a'.repeat(32);
    let nest = changeNest(newNest(), { kind: 'lay', theme: 'leaf', inherited: 'calm', id });
    nest = changeNest(changeNest(nest, { kind: 'warm' }), { kind: 'warm' });
    nest = changeNest(nest, { kind: 'hatch' });
    nest = changeNest(nest, { kind: 'familyName', id, name: '솜이' });
    nest = changeNest(nest, { kind: 'featureChild', id });
    nest = changeNest(nest, { kind: 'familyCare', id, day: '2026-12-04', action: 'learn' });
    const incoming = inspectCompanion(exportCompanion(emptyLife(), { nest }));
    if (!incoming) throw new Error('invalid');
    const merged = mergeCompanion(emptyLife(), {}, incoming);
    expect(merged?.prefs.nest?.familyProfiles).toEqual(nest.familyProfiles);
    expect(merged?.prefs.nest?.featuredChild).toBe(id);
    const other = changeNest(nest, { kind: 'familyName', id, name: '다른 이름' });
    expect(mergeCompanion(emptyLife(), { nest: other }, incoming)).toBeNull();
  });

  it('서로 다른 일터 또는 알을 자동 덮어쓰지 않는다', () => {
    const a = recordWork(emptyLife(), { ...emptyWork(), role: 'civil' });
    const b = recordWork(emptyLife(), { ...emptyWork(), role: 'intern' });
    if (!a || !b) throw new Error('invalid');
    const incoming = inspectCompanion(exportCompanion(b, {}));
    if (!incoming) throw new Error('invalid');
    expect(mergeCompanion(a, {}, incoming)).toBeNull();
    const sun = { ...newNest(), egg: { theme: 'sun' as const, stage: 0 as const } };
    const leaf = { ...newNest(), egg: { theme: 'leaf' as const, stage: 0 as const } };
    const nestIncoming = inspectCompanion(exportCompanion(emptyLife(), { nest: leaf }));
    if (!nestIncoming) throw new Error('invalid');
    expect(mergeCompanion(emptyLife(), { nest: sun }, nestIncoming)).toBeNull();
  });
  it('한글과 이모지의 실제 UTF-8 바이트 제한을 검사한다', () => {
    expect(exceedsUtf8Limit('가🐦a', 8)).toBe(false);
    expect(exceedsUtf8Limit('가🐦a', 7)).toBe(true);
    expect(exceedsUtf8Limit('\ud800', 3)).toBe(false);
    const raw = exportCompanion(emptyLife(), {});
    const oversized = raw.slice(0, -1) + ',"extra":"' + '가'.repeat(1_000_001) + '"}';
    expect(inspectCompanion(oversized)).toEqual(inspectCompanion(raw));
    expect(inspectCompanion('가'.repeat(3_000_001))).toBeNull();
  });
  it('미래 버전과 변조된 알 상태를 거부한다', () => {
    expect(inspectCompanion('{"format":"hobong-companion","version":2}')).toBeNull();
    const pack = JSON.parse(exportCompanion(emptyLife(), { nest: newNest() }));
    pack.prefs.nest.egg = { theme: 'sun', stage: 3 };
    expect(inspectCompanion(JSON.stringify(pack))).toBeNull();
  });
});
