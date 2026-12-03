import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { rulesFor } from '../../src/lib/rules/index.ts';

it('장기재직휴가: 2025·2026년 개정령의 시행일과 일수를 대조한다', () => {
  const path = join(process.cwd(), 'docs/sources/2026/service-reg-leave.txt');
  const text = readFileSync(path, 'utf8');
  const cases = [
    ['제36442호', '2026-06-23', 5, 10, 3, '5년 이상 10년 미만'],
    ['제35665호', '2025-07-22', 10, 20, 5, '10년 이상 20년 미만'],
    ['제35665호', '2025-07-22', 20, null, 7, '20년 이상'],
  ] as const;
  const tiers = rulesFor(2026).leave.longService.tiers;
  for (const [decree, effective, fromYears, toYears, days, label] of cases) {
    expect(text).toContain(`대통령령 ${decree} | ${effective} | ${label} | ${days}일`);
    expect(tiers.find((tier) => tier.fromYears === fromYears)).toMatchObject({
      effective,
      fromYears,
      toYears,
      days,
    });
  }
});
