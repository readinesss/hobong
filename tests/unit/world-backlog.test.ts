// 호봉월드 과제판(docs/world/BACKLOG.md)의 형식과 의존 관계를 검사한다.
// 여러 AI가 같은 파일을 고치므로, 카드 하나가 틀려도 'world:tasks' 가 엉뚱한 과제를 고르지 않게 막는다.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  checkBacklog,
  parseBacklog,
  progress,
  readyCards,
} from '../../scripts/lib/world-backlog.mjs';

const BACKLOG = readFileSync(new URL('../../docs/world/BACKLOG.md', import.meta.url), 'utf8');

function card(id: string, meta: string, extra = '') {
  return [
    `### ${id} · 시험 카드`,
    `- 상태: ${meta}`,
    '- 목표: 시험한다.',
    '- 완료 기준:',
    '  - 확인한다.',
    '- 손댈 곳: `src/world/`',
    extra,
  ].join('\n');
}

function doc(...cards: string[]) {
  return ['# 과제', '', '## M1 시험 — v0.15', '', ...cards].join('\n');
}

describe('docs/world/BACKLOG.md', () => {
  const parsed = parseBacklog(BACKLOG);

  it('형식과 의존 관계에 문제가 없다', () => {
    expect(checkBacklog(parsed)).toEqual([]);
  });

  it('단계 M0~M6 아래에 과제가 있고, 모든 카드가 제 단계 밑에 있다', () => {
    expect(parsed.milestones.map((m) => m.id)).toEqual(['M0', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6']);
    expect(parsed.cards.length).toBeGreaterThanOrEqual(70);
    for (const c of parsed.cards) expect(c.id.slice(1, 2)).toBe(c.milestone?.slice(1));
  });

  it('완료 기준과 손댈 곳이 없는 카드가 없다', () => {
    for (const c of parsed.cards) {
      expect(c.criteria.length, c.id).toBeGreaterThan(0);
      expect(c.files, c.id).not.toBe('');
    }
  });

  it('진행 현황의 합이 카드 수와 같다', () => {
    const stages = progress(parsed.cards, parsed.milestones);
    expect(stages.reduce((sum, s) => sum + s.total, 0)).toBe(parsed.cards.length);
  });

  it('시작할 수 있는 과제가 하나 이상 있다(모두 끝났거나 막혀 있지 않다)', () => {
    const open = parsed.cards.some((c) => c.status !== '완료');
    if (open) expect(readyCards(parsed.cards).length).toBeGreaterThan(0);
  });
});

describe('parseBacklog · checkBacklog', () => {
  it('바른 카드를 읽는다', () => {
    const p = parseBacklog(doc(card('W1-01', '완료(abc1234) · 트랙: R · 크기: M · 의존: 없음')));
    expect(checkBacklog(p)).toEqual([]);
    expect(p.cards[0]).toMatchObject({
      id: 'W1-01',
      title: '시험 카드',
      milestone: 'M1',
      status: '완료',
      commit: 'abc1234',
      track: 'R',
      size: 'M',
      deps: [],
      criteria: ['확인한다.'],
    });
    expect(p.milestones[0]).toMatchObject({ id: 'M1', title: '시험', version: 'v0.15' });
  });

  it('ID 중복을 잡는다', () => {
    const p = parseBacklog(
      doc(
        card('W1-01', '대기 · 트랙: R · 크기: M · 의존: 없음'),
        card('W1-01', '대기 · 트랙: R · 크기: M · 의존: 없음'),
      ),
    );
    expect(checkBacklog(p).join('\n')).toContain('ID가 겹쳐요');
  });

  it('없는 의존과 자기 의존을 잡는다', () => {
    const p = parseBacklog(
      doc(
        card('W1-01', '대기 · 트랙: R · 크기: M · 의존: W1-09'),
        card('W1-02', '대기 · 트랙: R · 크기: M · 의존: W1-02'),
      ),
    );
    const errors = checkBacklog(p).join('\n');
    expect(errors).toContain('의존 W1-09 카드가 없어요');
    expect(errors).toContain('자기 자신에 의존해요');
  });

  it('의존 순환을 잡는다', () => {
    const p = parseBacklog(
      doc(
        card('W1-01', '대기 · 트랙: R · 크기: M · 의존: W1-03'),
        card('W1-02', '대기 · 트랙: R · 크기: M · 의존: W1-01'),
        card('W1-03', '대기 · 트랙: R · 크기: M · 의존: W1-02'),
      ),
    );
    expect(checkBacklog(p).join('\n')).toMatch(
      /의존이 돌고 있어요: W1-0\d → W1-0\d → W1-0\d → W1-0\d/,
    );
  });

  it('상태·트랙·크기 표기와 완료 커밋 형식을 잡는다', () => {
    const errors = checkBacklog(
      parseBacklog(
        doc(
          card('W1-01', '끝남 · 트랙: R · 크기: M · 의존: 없음'),
          card('W1-02', '대기 · 트랙: Z · 크기: XL · 의존: 없음'),
          card('W1-03', '완료(abc) · 트랙: R · 크기: M · 의존: 없음'),
        ),
      ),
    ).join('\n');
    expect(errors).toContain("상태 '끝남'");
    expect(errors).toContain("트랙 'Z'");
    expect(errors).toContain("크기 'XL'");
    expect(errors).toContain("상태 '완료(abc)'");
  });

  it('상태 줄이 틀리면 형식을 알려 준다', () => {
    const errors = checkBacklog(
      parseBacklog(doc(card('W1-01', '대기 · 트랙:R · 크기: M · 의존: 없음'))),
    ).join('\n');
    expect(errors).toContain('상태 줄 형식');
    expect(errors).toContain('상태 줄이 없어요');
  });

  it('완료 기준이 빈 카드를 잡는다', () => {
    const text = doc(
      '### W1-01 · 빈 카드\n- 상태: 대기 · 트랙: R · 크기: M · 의존: 없음\n- 목표: 시험\n- 완료 기준:\n- 손댈 곳: `x`',
    );
    expect(checkBacklog(parseBacklog(text)).join('\n')).toContain('완료 기준이 없어요');
  });

  it('단계와 ID 앞자리가 다르거나 제목 형식이 틀리면 잡는다', () => {
    const errors = checkBacklog(
      parseBacklog(
        doc(card('W2-01', '대기 · 트랙: R · 크기: M · 의존: 없음'), '### W1-1 · 짧은 번호'),
      ),
    ).join('\n');
    expect(errors).toContain('W2-01 은 M1 단계 밑에 있어요');
    expect(errors).toContain('카드 제목은');
  });

  it('완료 카드의 의존이 끝나지 않았으면 잡는다', () => {
    const p = parseBacklog(
      doc(
        card('W1-01', '대기 · 트랙: R · 크기: M · 의존: 없음'),
        card('W1-02', '완료(abc1234) · 트랙: R · 크기: M · 의존: W1-01'),
      ),
    );
    expect(checkBacklog(p).join('\n')).toContain("W1-02 는 완료인데 의존 W1-01 는 '대기'");
  });
});

describe('readyCards', () => {
  it('대기이면서 의존이 모두 완료된 과제만 고른다', () => {
    const p = parseBacklog(
      doc(
        card('W1-01', '완료(abc1234) · 트랙: R · 크기: M · 의존: 없음'),
        card('W1-02', '대기 · 트랙: R · 크기: M · 의존: W1-01'),
        card('W1-03', '대기 · 트랙: R · 크기: M · 의존: W1-02'),
        card('W1-04', '보류 · 트랙: R · 크기: M · 의존: 없음'),
        card('W1-05', '진행 · 트랙: R · 크기: M · 의존: 없음'),
      ),
    );
    expect(readyCards(p.cards).map((c) => c.id)).toEqual(['W1-02']);
  });
});
