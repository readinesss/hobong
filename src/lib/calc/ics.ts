/**
 * 달력 파일(iCalendar, RFC 5545) 만들기(#36). 순수 함수만 둔다 — 무엇을 넣을지는 schedule-export.ts 가 정한다.
 *
 * - 줄 끝은 CRLF, 한 줄은 75옥텟(UTF-8 바이트)을 넘지 않게 접는다(§3.1). 접는 자리는 글자 사이다:
 *   한글 한 글자(3바이트)·이모지(4바이트)를 가르지 않고, 이어 붙는 글자(결합 부호·ZWJ·이체 선택자·피부색·
 *   국기 짝·한글 조합형 중성·종성)도 앞 글자와 떼지 않는다.
 * - TEXT 값의 \ ; , 줄바꿈은 이스케이프한다(§3.3.11). 그 밖의 제어 문자는 뺀다.
 * - 일정은 모두 종일 일정(DTSTART;VALUE=DATE, DTEND 는 다음 날 — §3.6.1 의 '하루짜리 기념일').
 *   날짜만 쓰므로 시간대(VTIMEZONE)가 필요 없고, 어느 나라 달력에서 열어도 날짜가 같다.
 * - UID 는 부르는 쪽이 주는 고정 키로 만든다. 같은 일정은 다시 받아도 같은 UID 라 달력이 겹치지 않고 고쳐 쓴다.
 */
import { addDays, type Ymd } from './date.ts';

export const ICS_PRODID = '-//hobong//hobong schedule export//KO';
/** UID 의 @ 뒤. 개인정보 없이 '호봉에서 만든 일정'임만 나타낸다 */
export const ICS_UID_DOMAIN = 'hobong.calendar';
const MAX_OCTETS = 75;

/** 알림: 없음 / 전날 오전 9시 / 당일 오전 9시 */
export type IcsAlarm = 'none' | 'eve-9' | 'day-9';

/** 종일 일정의 시작(그날 0시) 기준 알림 시점 */
const ALARM_TRIGGER: Record<Exclude<IcsAlarm, 'none'>, string> = {
  'eve-9': '-PT15H',
  'day-9': 'PT9H',
};

export interface IcsEvent {
  /** UID 의 @ 앞. 영문·숫자·-·_ 만(같은 일정이면 늘 같은 값) */
  key: string;
  date: Ymd;
  summary: string;
  description?: string;
}

export interface IcsCalendar {
  /** 달력 이름(X-WR-CALNAME) */
  name: string;
  events: readonly IcsEvent[];
  /** 파일을 만든 때(DTSTAMP, UTC) */
  stamp: Date;
  alarm?: IcsAlarm;
}

/** TEXT 값 이스케이프(§3.3.11): \ → \\, ; → \;, , → \,, 줄바꿈 → \n. 다른 제어 문자는 뺀다 */
export function escapeText(value: string): string {
  return (
    value
      .replace(/\r\n|\r|\n/g, '\n')
      // eslint-disable-next-line no-control-regex -- 제어 문자를 지우려고 일부러 찾는다
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\n/g, '\\n')
  );
}

function octetsOf(codePoint: number): number {
  if (codePoint < 0x80) return 1;
  if (codePoint < 0x800) return 2;
  if (codePoint < 0x10000) return 3;
  return 4;
}

/** 문자열의 UTF-8 바이트 수(짝 없는 서로게이트는 TextEncoder 처럼 U+FFFD 3바이트로 센다) */
export function utf8Length(value: string): number {
  let n = 0;
  for (const ch of value) n += octetsOf(ch.codePointAt(0) as number);
  return n;
}

/** 앞 글자에 붙어 한 글자로 보이는 것: 결합 부호, ZWJ, 이체 선택자, 피부색, 태그 문자, 한글 조합형 중성·종성 */
const EXTEND = /^(?:\p{M}|‍|[︀-️]|[\u{1f3fb}-\u{1f3ff}]|[\u{e0020}-\u{e007f}]|[ᅠ-ᇿ]|[ힰ-퟿])$/u;
const REGIONAL = /^[\u{1f1e6}-\u{1f1ff}]$/u;

/** 접을 때 가르지 않을 덩어리(완전한 글자 경계 규칙의 줄임판 — 달력 제목에 쓰일 만한 글자를 다룬다) */
function clusters(value: string): string[] {
  const out: string[] = [];
  let prev = '';
  let regionalOpen = false;
  for (const ch of value) {
    const last = out.length - 1;
    const joins =
      last >= 0 && (EXTEND.test(ch) || prev === '‍' || (regionalOpen && REGIONAL.test(ch)));
    if (joins) {
      out[last] += ch;
      regionalOpen = false;
    } else {
      out.push(ch);
      regionalOpen = REGIONAL.test(ch);
    }
    prev = ch;
  }
  return out;
}

/**
 * 한 줄(content line)을 75옥텟 이하의 물리적 줄로 접는다(§3.1). 이어지는 줄은 공백 하나로 시작하고
 * 그 공백도 75옥텟에 든다. 줄 끝 CRLF 는 붙이지 않는다(이어 붙이는 쪽이 붙인다).
 */
export function foldLine(line: string): string {
  if (utf8Length(line) <= MAX_OCTETS) return line;
  const rows: string[] = [];
  let row = '';
  let used = 0;
  const limit = () => (rows.length === 0 ? MAX_OCTETS : MAX_OCTETS - 1);
  const pushPiece = (piece: string, size: number) => {
    if (used + size > limit() && row !== '') {
      rows.push(row);
      row = '';
      used = 0;
    }
    row += piece;
    used += size;
  };
  for (const cluster of clusters(line)) {
    const size = utf8Length(cluster);
    if (size <= MAX_OCTETS - 1) {
      pushPiece(cluster, size);
    } else {
      // 한 덩어리가 한 줄보다 길면(있을 법하지 않다) 코드 포인트 사이에서 가른다 — 바이트 중간은 여전히 아니다
      for (const ch of cluster) pushPiece(ch, octetsOf(ch.codePointAt(0) as number));
    }
  }
  if (row !== '') rows.push(row);
  return rows.join('\r\n ');
}

/** 2026-11-28 → 20261128 */
function icsDate(date: Ymd): string {
  return date.replace(/-/g, '');
}

/** UTC 날짜-시각(§3.3.5 형식 2): 20261128T013000Z */
export function icsStamp(at: Date): string {
  return at
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z')
    .replace(/[-:]/g, '');
}

/** UID 키에 쓸 수 없는 글자를 '-'로 */
function safeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9_-]/g, '-');
}

export function eventUid(key: string): string {
  return `${safeKey(key)}@${ICS_UID_DOMAIN}`;
}

/** 달력 파일 전체(CRLF 로 끝난다) */
export function buildIcs(cal: IcsCalendar): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${ICS_PRODID}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(cal.name)}`,
  ];
  const stamp = icsStamp(cal.stamp);
  const alarm = cal.alarm ?? 'none';
  const seen = new Set<string>();
  for (const event of cal.events) {
    const uid = eventUid(event.key);
    // 같은 UID 가 한 파일에 두 번 나오면 달력이 하나를 버린다 — 부르는 쪽의 실수라 먼저 것만 둔다
    if (seen.has(uid)) continue;
    seen.add(uid);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(event.date)}`,
      `DTEND;VALUE=DATE:${icsDate(addDays(event.date, 1))}`,
      `SUMMARY:${escapeText(event.summary)}`,
    );
    if (event.description) lines.push(`DESCRIPTION:${escapeText(event.description)}`);
    // 종일 일정이 '바쁨'으로 잡혀 회의 잡기를 막지 않게
    lines.push('TRANSP:TRANSPARENT', 'SEQUENCE:0');
    if (alarm !== 'none') {
      lines.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `TRIGGER:${ALARM_TRIGGER[alarm]}`,
        `DESCRIPTION:${escapeText(event.summary)}`,
        'END:VALARM',
      );
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

/** 내려받는 파일 이름. ASCII 만, 받은 날짜만 넣는다(개인정보 없음) */
export function icsFileName(today: Ymd): string {
  return `hobong-calendar-${icsDate(today)}.ics`;
}
