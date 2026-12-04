import { describe, expect, it } from 'vitest';
import {
  appendLedger,
  emptyWork,
  manualLeaveBalance,
  readWork,
  recordedPay,
  voidLedger,
} from '../../src/lib/character/life.ts';

describe('원장 정정', () => {
  it('취소된 원문은 보존하고 잔액·실지급 합계에서만 제외한다', () => {
    const base = { ...emptyWork(), leave: 600, leaveAt: '2026-12-01' };
    const a = appendLedger(base, { kind: 'leave', day: '2026-12-02', amount: 60, note: '원본' });
    if (!a) throw new Error('record');
    const b = appendLedger(a, { kind: 'pay', day: '2026-12-03', amount: 1000, note: '' });
    if (!b) throw new Error('record');
    expect(manualLeaveBalance(b)).toBe(540);
    expect(recordedPay(b)).toBe(1000);
    const c = voidLedger(b, 0);
    if (!c) throw new Error('void');
    expect(manualLeaveBalance(c)).toBe(600);
    expect(c.ledger[0]?.note).toBe('원본');
    expect(voidLedger(c, 0)).toBeNull();
    const d = voidLedger(c, 1);
    if (!d) throw new Error('void');
    expect(recordedPay(d)).toBe(0);
    expect(readWork(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });
});
