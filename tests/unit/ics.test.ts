/**
 * 달력 파일 내보내기(#36): 줄 접기·이스케이프·UID 안정성, 월급날 당김이 Calendar 와 같은지,
 * 홈 일정(milestones)과 같은 날짜인지, 금액·개인정보가 기본으로 빠지는지. 문법은 독립 검사기(ics-lint)로 본다.
 */
import { describe, expect, it } from 'vitest';
import { Calendar } from '../../src/lib/calc/calendar.ts';
import { addDays, dayOfWeek, daysInMonth, formatYmd, type Ymd } from '../../src/lib/calc/date.ts';
import {
  buildIcs,
  escapeText,
  eventUid,
  foldLine,
  icsFileName,
  utf8Length,
} from '../../src/lib/calc/ics.ts';
import { buildMilestones } from '../../src/lib/calc/milestones.ts';
import {
  collectSchedule,
  SCHEDULE_GROUPS,
  scheduleRangeEnd,
  type ScheduleInput,
  type ScheduleRange,
} from '../../src/lib/calc/schedule-export.ts';
import { rulesFor } from '../../src/lib/rules/index.ts';
import type { Profile } from '../../src/lib/store/schema.ts';
import { lintIcs } from './ics-lint.ts';

const enc = new TextEncoder();
const octets = (s: string) => enc.encode(s).length;
const unfold = (s: string) => s.replace(/\r\n[ \t]/g, '');

const profile: Profile = {
  nickname: '김비밀주무관',
  birthDate: '1995-05-20',
  hireDate: '2022-09-01',
  track: 'general',
  series: '행정',
  seriesJikryu: null,
  payTable: 'table3',
  rank: '9',
  rankDate: '2022-09-01',
  step: 5,
  nextStepDate: '2027-01-01',
  stepAsOf: '2026-11-25',
  overrides: { longServiceDate: null, seniorDate: null, rankLimitDate: null },
  priorService: null,
};
const TODAY = '2026-11-28';
const cal = new Calendar(rulesFor);
const RETIRE = '2055-06-30';

function input(over: Partial<ScheduleInput> & { range?: ScheduleRange } = {}): ScheduleInput {
  const today = over.today ?? TODAY;
  const p = over.profile ?? profile;
  return {
    rules: rulesFor,
    cal,
    profile: p,
    payday: 20,
    today,
    end: scheduleRangeEnd(today, over.range ?? '1y', RETIRE) as Ymd,
    retireDate: RETIRE,
    milestones: buildMilestones(rulesFor, p, today),
    details: false,
    amounts: false,
    ...over,
  };
}

function ics(items: ReturnType<typeof collectSchedule>, alarm: 'none' | 'eve-9' = 'none') {
  return buildIcs({
    name: '호봉 일정',
    events: items,
    stamp: new Date('2026-11-28T01:30:00Z'),
    alarm,
  });
}

describe('줄 접기(§3.1)', () => {
  it('짧은 줄은 그대로, 긴 ASCII 줄은 75옥텟마다 접고 펼치면 같다', () => {
    expect(foldLine('SUMMARY:월급날')).toBe('SUMMARY:월급날');
    const line = `DESCRIPTION:${'a'.repeat(300)}`;
    const folded = foldLine(line);
    const rows = folded.split('\r\n');
    expect(rows.length).toBeGreaterThan(3);
    expect(rows[0]).toHaveLength(75);
    for (const row of rows.slice(1)) expect(row.startsWith(' ')).toBe(true);
    for (const row of rows) expect(octets(row)).toBeLessThanOrEqual(75);
    expect(unfold(folded)).toBe(line);
  });

  it('한글(3바이트)을 바이트 중간에서 가르지 않는다 — 앞머리 길이를 바꿔도', () => {
    for (let pad = 0; pad < 6; pad += 1) {
      const line = `SUMMARY:${'x'.repeat(pad)}${'가나다라마바사아자차카타파하'.repeat(8)}`;
      const folded = foldLine(line);
      for (const row of folded.split('\r\n')) {
        expect(octets(row)).toBeLessThanOrEqual(75);
        // 문자열 단위로 갈랐으므로 다시 인코딩·디코딩해도 그대로(깨진 글자 없음)
        expect(new TextDecoder('utf-8', { fatal: true }).decode(enc.encode(row))).toBe(row);
      }
      expect(unfold(folded)).toBe(line);
    }
  });

  it('이모지·ZWJ 가족·국기·피부색·결합 부호를 한 덩어리로 둔다', () => {
    const family = '👨‍👩‍👧';
    const flag = '🇰🇷';
    const thumb = '👍🏽';
    const accent = 'é';
    const heart = '❤️';
    const units = [family, flag, thumb, accent, heart, '한'];
    for (let pad = 0; pad < 12; pad += 1) {
      const body = Array.from({ length: 12 }, (_, i) => units[i % units.length]).join('');
      const line = `SUMMARY:${'y'.repeat(pad)}${body}${body}`;
      const folded = foldLine(line);
      const rows = folded.split('\r\n');
      for (const [i, row] of rows.entries()) {
        expect(octets(row)).toBeLessThanOrEqual(75);
        const content = i === 0 ? row : row.slice(1);
        // 이어지는 줄이 붙는 글자(ZWJ 뒤·결합 부호·이체 선택자·피부색·국기 둘째 짝)로 시작하지 않는다
        expect(content).not.toMatch(/^(?:‍|\p{M}|[︀-️]|[\u{1f3fb}-\u{1f3ff}])/u);
        expect(rows[i - 1] ?? '').not.toMatch(/‍$/);
      }
      // 국기는 짝이 갈리지 않는다: 접힌 자리 앞뒤를 이어 보아 짝수 개 지역 표시가 한 줄에
      for (const row of rows) {
        const ri = [...row].filter((c) => /[\u{1f1e6}-\u{1f1ff}]/u.test(c)).length;
        expect(ri % 2).toBe(0);
      }
      expect(unfold(folded)).toBe(line);
    }
  });

  it('utf8Length 는 TextEncoder 와 같다', () => {
    for (const s of ['abc', '가', '👨‍👩‍👧', 'é', '\ud800']) expect(utf8Length(s)).toBe(octets(s));
  });
});

describe('이스케이프(§3.3.11)', () => {
  it('백슬래시·쌍반점·쉼표·줄바꿈을 이스케이프하고 제어 문자는 뺀다', () => {
    expect(escapeText('a\\b;c,d\ne\r\nf\rg')).toBe('a\\\\b\\;c\\,d\\ne\\nf\\ng');
    // 탭은 TEXT 에 쓸 수 있다(TSAFE-CHAR 의 WSP)
    expect(escapeText('탭\t과\u0007벨')).toBe('탭\t과벨');
    expect(escapeText('콜론: 그대로')).toBe('콜론: 그대로');
  });
  it('이스케이프한 값도 검사기를 지난다', () => {
    const text = buildIcs({
      name: '호봉, 일정; 테스트\\',
      stamp: new Date('2026-11-28T00:00:00Z'),
      events: [
        {
          key: 'x',
          date: '2027-01-20',
          summary: '쉼표, 쌍반점; 역슬래시\\',
          description: '첫 줄\n둘째 줄',
        },
      ],
    });
    const res = lintIcs(text);
    expect(res.errors).toEqual([]);
    expect(res.calName).toBe('호봉, 일정; 테스트\\');
    expect(res.events[0]?.summary).toBe('쉼표, 쌍반점; 역슬래시\\');
    expect(res.events[0]?.description).toBe('첫 줄\n둘째 줄');
  });
});

describe('파일 전체', () => {
  it('기간·묶음·알림의 모든 조합이 검사기를 지난다(CRLF·75옥텟·필수 속성·UID 겹침 없음)', () => {
    for (const range of ['1y', '2y', 'retire'] as const)
      for (const details of [false, true])
        for (const amounts of [false, true])
          for (const alarm of ['none', 'eve-9'] as const) {
            const items = collectSchedule(input({ range, details, amounts }));
            const res = lintIcs(ics(items, alarm));
            expect(res.errors, `${range} ${details} ${amounts} ${alarm}`).toEqual([]);
            expect(res.events).toHaveLength(items.length);
            if (alarm === 'eve-9')
              expect(res.events.every((e) => e.alarms[0]?.trigger === '-PT15H')).toBe(true);
          }
  });

  it('UID 는 다시 받아도 같고(DTSTAMP 만 다르다), 개인정보가 없다', () => {
    const a = buildIcs({
      name: 'n',
      events: collectSchedule(input()),
      stamp: new Date('2026-11-28T00:00:00Z'),
    });
    const b = buildIcs({
      name: 'n',
      events: collectSchedule(input()),
      stamp: new Date('2026-12-01T09:00:00Z'),
    });
    const strip = (s: string) => s.replace(/^DTSTAMP:.*$/gm, '');
    expect(strip(a)).toBe(strip(b));
    expect(a).not.toBe(b);
    // 다음 날 다시 받아도 겹치는 일정의 UID 는 같다
    const later = collectSchedule(input({ today: '2026-12-15' }));
    const now = new Map(collectSchedule(input()).map((e) => [eventUid(e.key), e.date]));
    let shared = 0;
    for (const e of later) {
      const date = now.get(eventUid(e.key));
      if (date !== undefined) {
        shared += 1;
        expect(date).toBe(e.date);
      }
    }
    expect(shared).toBeGreaterThan(10);
    for (const uid of lintIcs(a).events.map((e) => e.uid)) {
      expect(uid).toMatch(/^[A-Za-z0-9_-]+@hobong\.calendar$/);
      expect(uid).not.toMatch(/9급|-9-|-9$/);
    }
  });

  it('파일 이름에는 받은 날짜만 있다', () => {
    expect(icsFileName('2026-11-28')).toBe('hobong-calendar-20261128.ics');
  });
});

/** 보수규정 제20조제2항을 이 테스트가 따로 적용: 토요일·일요일·공휴일이면 전날로 */
function expectedPayday(y: number, m: number, day: number): Ymd {
  const holidays = new Set(rulesFor(y).holidays.items.map((h) => h.date));
  let d = formatYmd({ y, m, d: Math.min(day, daysInMonth(y, m)) });
  while (dayOfWeek(d) === 6 || dayOfWeek(d) === 0 || holidays.has(d)) d = addDays(d, -1);
  return d;
}

describe('월급날·수당 지급일', () => {
  it('월급날은 매달 하나, 주말·공휴일 당김이 규정대로이고 Calendar.payday 와 같다', () => {
    for (const payday of [1, 8, 10, 15, 20, 25, 31]) {
      const items = collectSchedule(input({ payday, range: '2y' })).filter(
        (e) => e.group === 'payday',
      );
      expect(items.length).toBeGreaterThanOrEqual(23);
      expect(items[0]?.date).toBe(cal.nextPayday(TODAY, payday));
      for (const e of items) {
        const [y, m] = e.date.split('-').map(Number) as [number, number];
        const key = e.key.replace('payday-', '');
        const [ky, km] = key.split('-').map(Number) as [number, number];
        expect(e.date).toBe(cal.payday(ky, km, payday));
        if (rulesFor(ky).holidays.items.some((h) => h.date.startsWith(String(ky))))
          expect(e.date).toBe(expectedPayday(ky, km, payday));
        expect(y * 12 + m).toBeLessThanOrEqual(ky * 12 + km);
      }
    }
  });

  it('설 연휴에 걸린 2027년 2월 8일 월급날은 2월 5일(금)로 당긴다', () => {
    const items = collectSchedule(input({ payday: 8 }));
    const feb = items.find((e) => e.key === 'payday-2027-02');
    expect(feb?.date).toBe('2027-02-05');
    expect(feb?.description).toContain('앞당긴 날');
  });

  it('공휴일 자료가 없는 해(2028년)의 월급날은 공휴일 미반영으로 표시한다', () => {
    const items = collectSchedule(input({ range: '2y' })).filter((e) => e.group === 'payday');
    for (const e of items) {
      const none = e.date.startsWith('2028');
      expect(e.summary).toBe(none ? '월급날(공휴일 미반영)' : '월급날');
    }
    expect(items.some((e) => e.date.startsWith('2028'))).toBe(true);
  });

  it('정근수당은 1·7월 월급날, 명절휴가비는 설날·추석 당일(공휴일 자료가 있는 해만)', () => {
    const items = collectSchedule(input({ range: '2y' })).filter((e) => e.group === 'bonus');
    const dil = items.filter((e) => e.key.startsWith('diligence-2'));
    expect(dil.map((e) => e.date)).toEqual([
      cal.payday(2027, 1, 20),
      cal.payday(2027, 7, 20),
      cal.payday(2028, 1, 20),
      cal.payday(2028, 7, 20),
    ]);
    const hb = items.filter((e) => e.key.startsWith('holiday-bonus-'));
    expect(hb.map((e) => [e.date, e.summary])).toEqual([
      ['2027-02-07', '명절휴가비 기준일(설날)'],
      ['2027-09-15', '명절휴가비 기준일(추석)'],
    ]);
  });
});

describe('홈 일정과 같은 날짜', () => {
  it('기간 안의 홈 일정이 모두 같은 날짜로 들어간다(정기승급은 첫 번째가 홈과 같다)', () => {
    for (const range of ['1y', '2y', 'retire'] as const) {
      const inp = input({ range });
      const items = collectSchedule(inp);
      const ms = inp.milestones.filter((x) => x.date >= TODAY && x.date <= inp.end);
      const step = ms.find((m) => m.id.startsWith('step-'));
      if (step) expect(items.find((e) => e.group === 'step')?.date).toBe(step.date);
      // 홈 일정에서 온 것(월급날·정기승급·수당 지급일 자체를 뺀 나머지)과 홈 일정의 날짜 목록이 같다
      const fromHome = items.filter(
        (e) =>
          e.group !== 'payday' &&
          e.group !== 'step' &&
          !/^(diligence-2|holiday-bonus-)/.test(e.key),
      );
      expect(fromHome.map((e) => e.date)).toEqual(
        ms.filter((m) => !m.id.startsWith('step-')).map((m) => m.date),
      );
      expect(fromHome.length).toBeGreaterThan(0);
    }
  });

  it('정기승급은 승급기간마다 이어지고 정년까지면 최고호봉에서 멈춘다', () => {
    const steps = collectSchedule(input({ range: 'retire' })).filter((e) => e.group === 'step');
    expect(steps[0]?.date).toBe('2027-01-01');
    expect(steps[1]?.date).toBe('2028-01-01');
    expect(steps.length).toBeGreaterThan(5);
    expect(steps.length).toBeLessThan(40);
    expect(steps.every((e) => e.summary === '정기승급')).toBe(true);
    const detailed = collectSchedule(input({ range: 'retire', details: true })).filter(
      (e) => e.group === 'step',
    );
    expect(detailed[0]?.summary).toBe('정기승급 6호봉');
  });

  it('정년까지는 정년퇴직일에서 끝나고 그 뒤는 없다', () => {
    const items = collectSchedule(input({ range: 'retire' }));
    expect(items.at(-1)?.date).toBe(RETIRE);
    expect(items.every((e) => e.date <= RETIRE)).toBe(true);
    expect(scheduleRangeEnd(TODAY, 'retire', null)).toBeNull();
    expect(scheduleRangeEnd('2055-01-10', '1y', RETIRE)).toBe(RETIRE);
    expect(collectSchedule(input({ today: '2055-07-01', end: '2056-06-30' }))).toEqual([]);
  });

  it('묶음은 일곱 가지이고 모든 일정이 그중 하나에 든다', () => {
    const ids = new Set(SCHEDULE_GROUPS.map((g) => g.id));
    expect(ids.size).toBe(7);
    for (const e of collectSchedule(input({ range: 'retire' })))
      expect(ids.has(e.group)).toBe(true);
  });
});

describe('금액·개인정보', () => {
  const all = (over: Partial<ScheduleInput> = {}) =>
    ics(collectSchedule(input({ range: 'retire', ...over })));

  it('기본으로 금액이 없다', () => {
    const text = all();
    expect(text).not.toMatch(/\d원/);
    expect(text).not.toContain('추정치');
  });

  it('금액을 넣으면 봉급표 기준 추정치로 밝힌다', () => {
    const text = lintIcs(all({ amounts: true }))
      .events.map((e) => e.description)
      .join('\n');
    expect(text).toMatch(/월 봉급 [\d,]+원\. 봉급표 기준 추정치예요/);
    expect(text).toMatch(/[\d,]+원\. 봉급표 기준 추정치예요/);
  });

  it('닉네임·직렬·생년월일·계급 이름·호봉 숫자·연가 일수·지급률을 기본으로 넣지 않는다', () => {
    const text = unfold(all());
    for (const word of ['김비밀주무관', '행정', '1995', '19950520', '9급', '8급', '%'])
      expect(text, word).not.toContain(word);
    expect(text).not.toMatch(/\d+호봉/);
    expect(text).not.toMatch(/연가 \d+일/);
  });

  it('자세히 넣으면 홈에 보이는 제목이 그대로 들어간다(닉네임·직렬은 그래도 없다)', () => {
    const text = unfold(all({ details: true }));
    expect(text).toMatch(/정기승급 \d+호봉/);
    expect(text).not.toContain('김비밀주무관');
    expect(text).not.toContain('행정');
  });
});
