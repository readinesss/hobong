import { describe, expect, it } from 'vitest';
import { memoryStore } from '../../src/lib/store/storage.ts';
import {
  ARCHIVE_KEYS,
  captureArchive,
  inspectArchive,
  restoreEmptySlots,
} from '../../src/lib/store/recovery-archive.ts';

describe('전체 저장 원문 복구', () => {
  it('모든 문자열을 그대로 옮기고 다시 실행해도 변하지 않는다', () => {
    const a = memoryStore();
    for (const key of ARCHIVE_KEYS) a.setItem(key, '한글\\n' + key);
    const archive = inspectArchive(JSON.stringify(captureArchive(a)));
    if (!archive) throw new Error('archive');
    const b = memoryStore();
    expect(restoreEmptySlots(b, archive)).toBe('restored');
    expect(captureArchive(b)).toEqual(archive);
    expect(restoreEmptySlots(b, archive)).toBe('restored');
    b.setItem('hobong.data', 'existing');
    expect(restoreEmptySlots(b, archive)).toBe('conflict');
    expect(b.getItem('hobong.data')).toBe('existing');
  });
  it('각 쓰기 실패 지점에서 원본 파일로 이어서 복구한다', () => {
    const source = memoryStore();
    for (const key of ARCHIVE_KEYS) source.setItem(key, key);
    const archive = captureArchive(source);
    for (let fail = 0; fail < ARCHIVE_KEYS.length; fail += 1) {
      const target = memoryStore();
      let n = 0;
      const blocked = {
        ...target,
        setItem(key: string, value: string) {
          if (n++ === fail) throw new Error('denied');
          target.setItem(key, value);
        },
      };
      expect(restoreEmptySlots(blocked, archive)).toBe('partial');
      expect(target.getItem('hobong.data')).toBeNull();
      expect(restoreEmptySlots(target, archive)).toBe('restored');
      expect(captureArchive(target)).toEqual(archive);
    }
  });
  it('임의의 저장소 키와 미래 버전을 거부한다', () => {
    const raw = captureArchive(memoryStore());
    expect(inspectArchive(JSON.stringify({ ...raw, version: 2 }))).toBeNull();
    expect(
      inspectArchive(JSON.stringify({ ...raw, slots: { ...raw.slots, arbitrary: 'x' } })),
    ).toBeNull();
  });
});
