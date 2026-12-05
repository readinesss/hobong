// 호봉월드 과제판. docs/world/BACKLOG.md 를 읽어 지금 시작할 수 있는 과제를 보여 준다.
//
//   npm run world:tasks              지금 시작할 수 있는 과제와 단계별 진행 현황
//   npm run world:tasks -- --check   BACKLOG 형식 검사만 한다(이상이 있으면 실패)
//   npm run world:tasks -- --json    다른 도구가 읽을 JSON
//
// 진행 중인 과제(누가 잡았는지)는 이 파일이 아니라 이슈 #52 의 '작업 시작' 댓글을 본다.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TRACKS, checkBacklog, parseBacklog, progress, readyCards } from './lib/world-backlog.mjs';

const BACKLOG = fileURLToPath(new URL('../docs/world/BACKLOG.md', import.meta.url));
const args = process.argv.slice(2);
const parsed = parseBacklog(readFileSync(BACKLOG, 'utf8'));
const errors = checkBacklog(parsed);

if (errors.length > 0) {
  console.error(`BACKLOG 형식 문제 ${errors.length}건 (docs/world/README.md '카드 형식' 참고):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

const ready = readyCards(parsed.cards);
const stages = progress(parsed.cards, parsed.milestones);

if (args.includes('--check')) {
  console.log(
    `BACKLOG 형식 이상 없음: 단계 ${parsed.milestones.length}개, 과제 ${parsed.cards.length}개`,
  );
  process.exit(0);
}

if (args.includes('--json')) {
  const pick = ({ id, title, milestone, status, commit, track, size, deps }) => ({
    id,
    title,
    milestone,
    status,
    commit,
    track,
    size,
    deps,
  });
  console.log(
    JSON.stringify(
      { ready: ready.map(pick), progress: stages, cards: parsed.cards.map(pick) },
      null,
      2,
    ),
  );
  process.exit(0);
}

console.log('호봉월드 과제판 (docs/world/BACKLOG.md)\n');
console.log('단계별 진행');
for (const s of stages) {
  const extra = [s.doing && `진행 ${s.doing}`, s.held && `보류 ${s.held}`]
    .filter(Boolean)
    .join(', ');
  const bar = '■'.repeat(s.done) + '□'.repeat(s.total - s.done);
  // 한글은 고정폭 터미널에서 두 칸을 차지하므로, 폭이 일정한 숫자와 막대를 앞에 둔다.
  const count = `${String(s.done).padStart(2)}/${String(s.total).padEnd(2)}`;
  console.log(
    `  ${s.id} ${count} ${bar.padEnd(14, ' ')} ${s.title}${s.version ? ` (${s.version})` : ''}${extra ? `, ${extra}` : ''}`,
  );
}

console.log(`\n지금 시작할 수 있는 과제 ${ready.length}개`);
for (const card of ready) {
  console.log(`  ${card.id} · ${card.title}  [${TRACKS[card.track]} · ${card.size}]`);
}

const held = parsed.cards.filter((c) => c.status === '진행' || c.status === '보류');
if (held.length > 0) {
  console.log('\n진행·보류로 표시된 과제');
  for (const card of held) console.log(`  ${card.id} · ${card.title}  (${card.status})`);
}

console.log(
  "\n고르기 전에 이슈 #52 에서 같은 ID의 '작업 시작' 댓글(끝맺음 없는 것)이 있는지 확인하세요." +
    '\n일하는 순서: docs/world/README.md',
);
