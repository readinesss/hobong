// docs/world/BACKLOG.md 를 읽고 검사한다. 카드 형식은 docs/world/README.md '카드 형식'이 정본이다.
// 순수 함수만 둔다. 파일 읽기와 출력은 scripts/world-tasks.mjs 가 한다.

export const STATUSES = ['대기', '진행', '보류', '완료'];
export const TRACKS = {
  F: '기반',
  R: '그래픽',
  S: '시스템',
  C: '콘텐츠',
  H: '집·방',
  U: '화면·조작',
  A: '소리',
  Q: '품질',
};
export const SIZES = ['S', 'M', 'L'];

const MILESTONE = /^## (M(\d)) (.+?)(?: — (v[\d.~v]+))?\s*$/;
const CARD = /^### (W(\d)-\d{2}) · (\S.*)$/;
const META = /^- 상태: (\S+) · 트랙: (\S+) · 크기: (\S+) · 의존: (.+)$/;
const DONE = /^완료\(([0-9a-f]{7})\)$/;
const ID = /^W\d-\d{2}$/;

/**
 * @typedef {{ id: string, title: string, milestone: string | null, status: string, commit: string | null,
 *   track: string, size: string, deps: string[], goal: string, criteria: string[], files: string, line: number }} Card
 * @typedef {{ id: string, title: string, version: string | null, line: number }} Milestone
 */

/** @param {string} text */
export function parseBacklog(text) {
  /** @type {Card[]} */
  const cards = [];
  /** @type {Milestone[]} */
  const milestones = [];
  /** @type {string[]} */
  const errors = [];
  const lines = text.split(/\r?\n/);
  /** @type {Milestone | null} */
  let milestone = null;
  /** @type {Card | null} */
  let card = null;
  /** @type {'none' | 'criteria'} */
  let block = 'none';

  lines.forEach((raw, index) => {
    const line = index + 1;
    const where = `BACKLOG.md:${line}`;
    if (raw.startsWith('## ')) {
      card = null;
      const m = MILESTONE.exec(raw);
      if (!m) {
        errors.push(`${where} 단계 제목은 '## M<숫자> 이름 — v0.xx' 형식이어야 해요: ${raw}`);
        milestone = null;
        return;
      }
      milestone = { id: m[1], title: m[3], version: m[4] ?? null, line };
      milestones.push(milestone);
      return;
    }
    if (raw.startsWith('### ')) {
      block = 'none';
      const m = CARD.exec(raw);
      if (!m) {
        errors.push(`${where} 카드 제목은 '### W<단계>-<두 자리> · 이름' 형식이어야 해요: ${raw}`);
        card = null;
        return;
      }
      card = {
        id: m[1],
        title: m[3].trim(),
        milestone: milestone?.id ?? null,
        status: '',
        commit: null,
        track: '',
        size: '',
        deps: [],
        goal: '',
        criteria: [],
        files: '',
        line,
      };
      cards.push(card);
      if (!milestone) errors.push(`${where} ${m[1]} 이 단계 제목(## M…) 밑에 있지 않아요`);
      else if (`M${m[2]}` !== milestone.id)
        errors.push(
          `${where} ${m[1]} 은 ${milestone.id} 단계 밑에 있어요. ID 앞자리와 단계가 같아야 해요`,
        );
      return;
    }
    if (!card) return;
    if (raw.startsWith('- 상태:')) {
      block = 'none';
      const m = META.exec(raw);
      if (!m) {
        errors.push(
          `${where} ${card.id} 상태 줄 형식: '- 상태: 대기 · 트랙: R · 크기: M · 의존: W1-02'`,
        );
        return;
      }
      const [, status, track, size, deps] = m;
      const done = DONE.exec(status);
      card.status = done ? '완료' : status;
      card.commit = done ? done[1] : null;
      card.track = track;
      card.size = size;
      card.deps = deps.trim() === '없음' ? [] : deps.split(',').map((d) => d.trim());
      return;
    }
    if (raw.startsWith('- 목표:')) {
      block = 'none';
      card.goal = raw.slice('- 목표:'.length).trim();
      return;
    }
    if (raw.startsWith('- 완료 기준:')) {
      block = 'criteria';
      return;
    }
    if (raw.startsWith('- 손댈 곳:')) {
      block = 'none';
      card.files = raw.slice('- 손댈 곳:'.length).trim();
      return;
    }
    if (block === 'criteria' && /^ {2}- \S/.test(raw)) {
      card.criteria.push(raw.slice(4).trim());
      return;
    }
    if (raw.startsWith('- ')) {
      block = 'none';
      errors.push(`${where} ${card.id} 에 모르는 항목이 있어요: ${raw}`);
    }
  });

  return { cards, milestones, errors };
}

/**
 * 형식과 관계를 검사한다. 이상이 없으면 빈 배열.
 * @param {{ cards: Card[], errors: string[] }} parsed
 */
export function checkBacklog(parsed) {
  const errors = [...parsed.errors];
  const byId = new Map();
  for (const card of parsed.cards) {
    const at = `BACKLOG.md:${card.line} ${card.id}`;
    if (byId.has(card.id)) errors.push(`${at} ID가 겹쳐요(처음: ${byId.get(card.id).line}줄)`);
    else byId.set(card.id, card);
    if (!card.status) {
      errors.push(`${at} 상태 줄이 없어요`);
      continue;
    }
    if (!STATUSES.includes(card.status))
      errors.push(
        `${at} 상태 '${card.status}' 는 대기·진행·보류·완료(커밋7자리) 가운데 하나여야 해요`,
      );
    if (!(card.track in TRACKS))
      errors.push(
        `${at} 트랙 '${card.track}' 은 ${Object.keys(TRACKS).join('·')} 가운데 하나여야 해요`,
      );
    if (!SIZES.includes(card.size))
      errors.push(`${at} 크기 '${card.size}' 는 S·M·L 가운데 하나여야 해요(L보다 크면 쪼개요)`);
    if (!card.goal) errors.push(`${at} 목표가 없어요`);
    if (card.criteria.length === 0) errors.push(`${at} 완료 기준이 없어요`);
    if (!card.files) errors.push(`${at} 손댈 곳이 없어요`);
    for (const dep of card.deps) {
      if (!ID.test(dep))
        errors.push(`${at} 의존 '${dep}' 는 'W1-02' 형식이거나 '없음' 이어야 해요`);
      else if (dep === card.id) errors.push(`${at} 자기 자신에 의존해요`);
    }
    if (new Set(card.deps).size !== card.deps.length) errors.push(`${at} 의존이 겹쳐요`);
  }
  for (const card of parsed.cards) {
    for (const dep of card.deps) {
      if (!ID.test(dep) || dep === card.id) continue;
      const target = byId.get(dep);
      if (!target) errors.push(`BACKLOG.md:${card.line} ${card.id} 의존 ${dep} 카드가 없어요`);
      else if (card.status === '완료' && target.status !== '완료')
        errors.push(
          `BACKLOG.md:${card.line} ${card.id} 는 완료인데 의존 ${dep} 는 '${target.status}' 예요`,
        );
    }
  }
  for (const cycle of findCycles(parsed.cards))
    errors.push(`의존이 돌고 있어요: ${cycle.join(' → ')}`);
  return errors;
}

/** @param {Card[]} cards */
function findCycles(cards) {
  const byId = new Map(cards.map((c) => [c.id, c]));
  /** @type {Map<string, 'visiting' | 'done'>} */
  const state = new Map();
  /** @type {string[][]} */
  const cycles = [];
  /** @param {string} id @param {string[]} path */
  const visit = (id, path) => {
    const mark = state.get(id);
    if (mark === 'done') return;
    if (mark === 'visiting') {
      cycles.push([...path.slice(path.indexOf(id)), id]);
      return;
    }
    state.set(id, 'visiting');
    for (const dep of byId.get(id)?.deps ?? []) if (byId.has(dep)) visit(dep, [...path, id]);
    state.set(id, 'done');
  };
  for (const card of cards) visit(card.id, []);
  return cycles;
}

/**
 * 지금 시작할 수 있는 과제: 상태가 대기이고 의존이 모두 완료.
 * @param {Card[]} cards
 */
export function readyCards(cards) {
  const done = new Set(cards.filter((c) => c.status === '완료').map((c) => c.id));
  return cards.filter((c) => c.status === '대기' && c.deps.every((d) => done.has(d)));
}

/**
 * 단계별 진행 현황.
 * @param {Card[]} cards
 * @param {Milestone[]} milestones
 */
export function progress(cards, milestones) {
  return milestones.map((m) => {
    const own = cards.filter((c) => c.milestone === m.id);
    const count = (/** @type {string} */ s) => own.filter((c) => c.status === s).length;
    return {
      id: m.id,
      title: m.title,
      version: m.version,
      total: own.length,
      done: count('완료'),
      doing: count('진행'),
      held: count('보류'),
    };
  });
}
