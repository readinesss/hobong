import { expect, it } from 'vitest';
import notice from '../../data/recruitment-2026-9-reference.json';

it('2026 국가직 9급 당초 모집표 합계와 경찰청 구분 모집을 대조한다', () => {
  expect(notice.rows.reduce((sum, row) => sum + row.total, 0)).toBe(3802);
  expect(notice.rows.length).toBe(33);
  expect(notice.rows.find((row) => row.unit === '경찰청 전국')?.total).toBe(80);
  expect(new Set(notice.rows.map((row) => [row.series, row.jikryu, row.unit].join('/'))).size).toBe(
    33,
  );
});
