/* eslint-disable no-control-regex -- 제어 문자가 섞였는지 일부러 찾는다 */
/**
 * 독립 검사기: 만든 달력 파일이 RFC 5545 문법을 지키는지 본다(src/lib/calc/ics.ts 를 가져오지 않는다 —
 * 만든 쪽의 실수를 같은 코드로 덮지 않게). 단위 테스트와 e2e(내려받은 파일)가 함께 쓴다.
 *
 * 보는 것
 * - 바이트: 올바른 UTF-8, 줄 끝은 모두 CRLF(맨 끝 포함), 맨 CR·LF 없음, 물리적 줄은 75옥텟 이하
 * - 접기: 이어지는 줄은 공백(또는 탭) 하나로 시작, 펼친 뒤 빈 줄 없음
 * - 줄 문법: name *(";" param) ":" value — name 은 iana-token/x-name, 매개변수 값은 따옴표 문자열이거나 금지 글자 없음
 * - 값: 제어 문자 없음, TEXT 속성의 백슬래시는 \\ \; \, \n \N 만, 이스케이프 안 된 ; , 없음
 * - 구조: VCALENDAR 하나 > VEVENT > VALARM, BEGIN/END 짝, VERSION:2.0·PRODID 한 번씩
 * - VEVENT: UID·DTSTAMP·DTSTART 한 번씩, UID 겹치지 않음, DTSTAMP 는 UTC 날짜-시각,
 *   DTSTART;VALUE=DATE 는 있는 날짜, DTEND 는 DTSTART 보다 뒤
 * - VALARM: ACTION·TRIGGER 한 번씩, DISPLAY 면 DESCRIPTION
 */

export interface LintEvent {
  uid: string;
  /** YYYY-MM-DD */
  date: string;
  end: string | null;
  summary: string;
  description: string;
  alarms: { action: string; trigger: string }[];
}

export interface LintResult {
  errors: string[];
  calName: string | null;
  events: LintEvent[];
  /** 펼친 줄(검사·디버깅용) */
  lines: string[];
}

const NAME = /^(?:X-[A-Za-z0-9-]+|[A-Za-z0-9-]+)$/;
// param-value = paramtext / quoted-string. paramtext 에는 " ; : , 가 없다
const PARAM =
  /^([A-Za-z0-9-]+)=((?:"[^"\u0000-\u0008\u000a-\u001f\u007f]*"|[^";:,\u0000-\u0008\u000a-\u001f\u007f]*)(?:,(?:"[^"]*"|[^";:,]*))*)$/;
const TEXT_PROPS = new Set(['SUMMARY', 'DESCRIPTION', 'X-WR-CALNAME', 'LOCATION', 'COMMENT']);

function unescapeText(value: string): string {
  return value.replace(/\\([\\;,nN])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));
}

function validDate(text: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d)
    return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/** 줄 하나를 이름·매개변수·값으로(따옴표 안의 : ; 는 가르지 않는다) */
function splitLine(line: string): { name: string; params: string[]; value: string } | null {
  let quoted = false;
  const cuts: number[] = [];
  let colon = -1;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch === ';') cuts.push(i);
    else if (!quoted && ch === ':') {
      colon = i;
      break;
    }
  }
  if (colon < 0) return null;
  const head = line.slice(0, colon);
  const bounds = [-1, ...cuts.filter((c) => c < colon), colon];
  const parts: string[] = [];
  for (let i = 0; i < bounds.length - 1; i += 1)
    parts.push(head.slice((bounds[i] as number) + 1, bounds[i + 1]));
  const [name, ...params] = parts;
  return { name: name ?? '', params, value: line.slice(colon + 1) };
}

export function lintIcs(input: Uint8Array | string): LintResult {
  const errors: string[] = [];
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return { errors: ['UTF-8 이 아니다'], calName: null, events: [], lines: [] };
  }
  if (text.charCodeAt(0) === 0xfeff) errors.push('BOM 이 있다');
  if (!text.endsWith('\r\n')) errors.push('CRLF 로 끝나지 않는다');
  if (/\r(?!\n)/.test(text) || /(?<!\r)\n/.test(text)) errors.push('CRLF 가 아닌 줄 끝이 있다');

  const physical = text.split('\r\n');
  physical.pop();
  const encoder = new TextEncoder();
  physical.forEach((row, i) => {
    const size = encoder.encode(row).length;
    if (size > 75) errors.push(`${i + 1}번째 줄이 ${size}옥텟`);
  });

  // 펼치기
  const lines: string[] = [];
  physical.forEach((row, i) => {
    if (row.startsWith(' ') || row.startsWith('\t')) {
      if (lines.length === 0) errors.push('첫 줄이 이어지는 줄이다');
      else lines[lines.length - 1] += row.slice(1);
    } else {
      if (row === '') errors.push(`${i + 1}번째 줄이 비었다`);
      lines.push(row);
    }
  });

  const stack: string[] = [];
  const events: LintEvent[] = [];
  const uids = new Set<string>();
  let calName: string | null = null;
  let calCount = 0;
  let calProps: Record<string, number> = {};
  let ev: (LintEvent & { counts: Record<string, number> }) | null = null;
  let alarm: { action: string; trigger: string; counts: Record<string, number> } | null = null;

  lines.forEach((line, i) => {
    const where = `줄 ${i + 1}(${line.slice(0, 30)})`;
    const parsed = splitLine(line);
    if (!parsed) {
      errors.push(`${where}: 쌍점이 없다`);
      return;
    }
    const { name, params, value } = parsed;
    if (!NAME.test(name)) errors.push(`${where}: 이름 '${name}'`);
    for (const p of params) if (!PARAM.test(p)) errors.push(`${where}: 매개변수 '${p}'`);
    if (/[\u0000-\u0008\u000a-\u001f\u007f]/.test(value)) errors.push(`${where}: 제어 문자`);
    const upper = name.toUpperCase();
    if (TEXT_PROPS.has(upper)) {
      const bad = value.replace(/\\[\\;,nN]/g, '');
      if (bad.includes('\\')) errors.push(`${where}: 잘못된 백슬래시`);
      if (/[;,]/.test(bad)) errors.push(`${where}: 이스케이프 안 된 ; 또는 ,`);
    }

    if (upper === 'BEGIN') {
      const top = stack[stack.length - 1];
      const ok =
        (value === 'VCALENDAR' && stack.length === 0) ||
        (value === 'VEVENT' && top === 'VCALENDAR') ||
        (value === 'VALARM' && top === 'VEVENT');
      if (!ok) errors.push(`${where}: ${value} 가 놓일 자리가 아니다`);
      stack.push(value);
      if (value === 'VCALENDAR') {
        calCount += 1;
        calProps = {};
      }
      if (value === 'VEVENT')
        ev = { uid: '', date: '', end: null, summary: '', description: '', alarms: [], counts: {} };
      if (value === 'VALARM') alarm = { action: '', trigger: '', counts: {} };
      return;
    }
    if (upper === 'END') {
      const top = stack.pop();
      if (top !== value) errors.push(`${where}: ${top ?? '없음'} 을 ${value} 로 닫았다`);
      if (value === 'VALARM' && alarm && ev) {
        if (alarm.counts.ACTION !== 1) errors.push(`${where}: VALARM ACTION`);
        if (alarm.counts.TRIGGER !== 1) errors.push(`${where}: VALARM TRIGGER`);
        if (alarm.action === 'DISPLAY' && alarm.counts.DESCRIPTION !== 1)
          errors.push(`${where}: DISPLAY 알림에 DESCRIPTION 이 없다`);
        if (!/^-?P(?:\d+W|(?:\d+D)?(?:T(?:\d+H)?(?:\d+M)?(?:\d+S)?)?)$/.test(alarm.trigger))
          errors.push(`${where}: TRIGGER '${alarm.trigger}'`);
        ev.alarms.push({ action: alarm.action, trigger: alarm.trigger });
        alarm = null;
      }
      if (value === 'VEVENT' && ev) {
        for (const key of ['UID', 'DTSTAMP', 'DTSTART'])
          if (ev.counts[key] !== 1) errors.push(`${where}: ${key} 가 ${ev.counts[key] ?? 0}번`);
        if (uids.has(ev.uid)) errors.push(`${where}: UID 겹침 ${ev.uid}`);
        uids.add(ev.uid);
        if (ev.end !== null && ev.end <= ev.date) errors.push(`${where}: DTEND 가 DTSTART 보다 앞`);
        const { counts: _counts, ...plain } = ev;
        void _counts;
        events.push(plain);
        ev = null;
      }
      if (value === 'VCALENDAR') {
        if (calProps.VERSION !== 1) errors.push('VERSION 이 한 번이 아니다');
        if (calProps.PRODID !== 1) errors.push('PRODID 가 한 번이 아니다');
      }
      return;
    }

    const top = stack[stack.length - 1];
    if (top === 'VALARM' && alarm) {
      alarm.counts[upper] = (alarm.counts[upper] ?? 0) + 1;
      if (upper === 'ACTION') alarm.action = value;
      if (upper === 'TRIGGER') alarm.trigger = value;
    } else if (top === 'VEVENT' && ev) {
      ev.counts[upper] = (ev.counts[upper] ?? 0) + 1;
      if (upper === 'UID') ev.uid = value;
      if (upper === 'DTSTAMP' && !/^\d{8}T\d{6}Z$/.test(value))
        errors.push(`${where}: DTSTAMP 형식`);
      if (upper === 'DTSTART' || upper === 'DTEND') {
        if (!params.includes('VALUE=DATE')) errors.push(`${where}: 종일 일정이 아니다`);
        const date = validDate(value);
        if (!date) errors.push(`${where}: 날짜 '${value}'`);
        else if (upper === 'DTSTART') ev.date = date;
        else ev.end = date;
      }
      if (upper === 'SUMMARY') ev.summary = unescapeText(value);
      if (upper === 'DESCRIPTION') ev.description = unescapeText(value);
    } else if (top === 'VCALENDAR') {
      calProps[upper] = (calProps[upper] ?? 0) + 1;
      if (upper === 'VERSION' && value !== '2.0') errors.push('VERSION 이 2.0 이 아니다');
      if (upper === 'X-WR-CALNAME') calName = unescapeText(value);
    } else {
      errors.push(`${where}: 구성 요소 밖의 속성`);
    }
  });
  if (stack.length > 0) errors.push(`닫히지 않음: ${stack.join(' > ')}`);
  if (calCount !== 1) errors.push(`VCALENDAR 가 ${calCount}개`);
  return { errors, calName, events, lines };
}
