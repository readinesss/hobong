// 빌드 후처리: (1) 단일 HTML인지 검증 (2) 외부 참조가 없는지 검증
// (3) 인라인 스크립트 해시 기반 CSP 주입 — 브라우저 수준에서 외부 통신을 차단한다.
// (4) 파일 머리에 출처·오픈소스 고지 주석 (5) 크기 예산 검사 (6) 내려받기용 사본(hobong.html) 생성
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO_URL } from '../src/lib/config.ts';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const WORLD = process.argv.includes('--world');
const DIST = fileURLToPath(new URL(WORLD ? '../dist-world/' : '../dist/', import.meta.url));
const INDEX = join(DIST, WORLD ? 'world.html' : 'index.html');

function fail(message) {
  console.error(`\n[postbuild] 실패: ${message}\n`);
  process.exit(1);
}

function listFiles(dir, base = '') {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = base ? `${base}/${name}` : name;
    if (statSync(full).isDirectory()) out.push(...listFiles(full, rel));
    else out.push(rel);
  }
  return out;
}

let html = readFileSync(INDEX, 'utf8');

// (1) 단일 파일 검증: dist에는 index.html(과 이전 실행이 만든 사본)만 있어야 한다.
const allowed = WORLD ? ['world.html'] : ['index.html', 'hobong.html'];
const extra = listFiles(DIST).filter((f) => !allowed.includes(f));
if (extra.length > 0) fail(`dist에 index.html 외의 파일이 있습니다: ${extra.join(', ')}`);

// (2) 외부 참조 검증
// 마크업: 리소스를 불러오는 속성이 없어야 한다(인라인 data: 는 허용).
const markup = html
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
const markupPatterns = [
  /<script\b[^>]*\bsrc\s*=/i,
  /<link\b[^>]*\bhref\s*=/i,
  /<(?:img|audio|video|source|iframe|embed|object)\b[^>]*\b(?:src|data)\s*=\s*["']?(?!data:|blob:)/i,
];
for (const re of markupPatterns) {
  const m = html.match(re);
  if (m) fail(`외부 리소스 참조가 남아 있습니다: ${m[0].slice(0, 120)}`);
}
if (/<script\b[^>]*\bsrc\s*=/i.test(markup)) fail('외부 스크립트 태그가 있습니다.');

// 스타일: url()은 data: 만, @import 는 금지.
for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
  const css = m[1];
  const badUrl = css.match(/url\(\s*["']?(?!data:|#)[^)"']{0,80}/i);
  if (badUrl) fail(`스타일에 외부 url()이 있습니다: ${badUrl[0]}`);
  if (/@import\b/i.test(css)) fail('스타일에 @import 가 있습니다.');
}

// 스크립트: 네트워크로 나가는 API를 쓰지 않아야 한다(CSP가 막지만 코드에도 없어야 한다).
// 하위 리소스 요청은 CSP가 막지만, 다른 페이지로 이동하거나 새 창을 여는 것은 CSP(메타 태그)로
// 막을 수 없으므로 여기서 막는다. 식별자 자체가 나오지 않아야 통과한다(fetch?.() 같은 우회 표기 포함).
const forbiddenApis = [
  /\bfetch\b/,
  /\bXMLHttpRequest\b/,
  /\bWebSocket\b/,
  /\bEventSource\b/,
  /\bsendBeacon\b/,
  /\bimportScripts\b/,
  /\bserviceWorker\s*\.\s*register\b/,
  /\bRTCPeerConnection\b/,
  /\bWebTransport\b/,
  /\bnew\s+(?:Shared)?Worker\b/,
  /(?<![\w.$])import\s*\(/,
  /\bwindow\s*\.\s*open\s*\(/,
  /(?<![\w.$])open\s*\(/,
  /\blocation\s*\.\s*(?:assign|replace)\s*\(/,
  /\blocation\s*(?:\.\s*href\s*)?=(?!=)/,
  /\.ping\s*=/,
  /\b_blank\b/,
];
// 대상 브라우저(chrome88·firefox78·safari14)에 없는 API. 빌드는 문법만 낮추고 API 는 채워 주지 않아서,
// 쓰면 그 브라우저에서 앱 전체가 멈춘다(배열·문자열의 .at() 은 Chrome 92·Safari 15.4, Object.hasOwn 은 Chrome 93).
// structuredClone(Chrome 98)은 Svelte 런타임이 Date 스냅숏에만 쓰므로 여기서 막지 않고 소스 검사로 막는다
// (tests/unit/sound.test.ts '대상 브라우저 호환').
const compatApis = [
  /\.at\(\s*-?\d/,
  /\bObject\s*\.\s*hasOwn\b/,
  /\.findLast(?:Index)?\(/,
  /\bAudioWorklet\b/,
  /\.toSorted\(|\.toReversed\(|\.toSpliced\(/,
  /\bObject\s*\.\s*groupBy\b/,
];
for (const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
  for (const re of forbiddenApis) {
    const hit = m[1].match(re);
    if (hit) fail(`스크립트에 네트워크 API 사용이 있습니다: ${hit[0]}`);
  }
  for (const re of compatApis) {
    const hit = m[1].match(re);
    if (hit) fail(`스크립트에 대상 브라우저가 모르는 API 가 있습니다: ${hit[0]}`);
  }
}

// (3) CSP 주입
const scriptHashes = [];
for (const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
  const body = m[1];
  if (!body.trim()) continue;
  scriptHashes.push(`'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`);
}
if (scriptHashes.length === 0) fail('인라인 스크립트를 찾지 못했습니다.');

const csp = [
  "default-src 'none'",
  `script-src ${scriptHashes.join(' ')}`,
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'font-src data:',
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');

if (/http-equiv=["']Content-Security-Policy["']/i.test(html)) {
  fail('CSP 메타 태그가 이미 있습니다. 빌드 산출물이 중복 처리되었습니다.');
}
const cspTag = `<meta http-equiv="Content-Security-Policy" content="${csp}">`;
const charsetRe = /<meta\s+charset=["']?utf-8["']?\s*\/?>/i;
if (!charsetRe.test(html)) fail('<meta charset> 태그를 찾지 못했습니다.');
html = html.replace(charsetRe, (tag) => `${tag}\n    ${cspTag}`);

// (4) 파일 머리에 출처와 오픈소스 고지를 남긴다(파일 하나만 돌아다녀도 무엇인지 알 수 있게).
const doctypeRe = /^\s*<!doctype html>/i;
if (!doctypeRe.test(html)) fail('<!doctype html> 로 시작하지 않습니다.');
const banner = [
  '<!--',
  `  ${WORLD ? '호봉월드 (hobong-world)' : '호봉 (hobong)'} v${pkg.version}`,
  WORLD
    ? '  오프라인 탐험 게임. 인사 정보 없이 실행합니다.'
    : '  공무원 호봉·월급·승급·연가·정년을 확인하는 픽셀아트 웹사이트.',
  '  이 파일 하나로 동작합니다. 서버가 없고, 외부로 아무것도 보내지 않습니다(아래 CSP로 차단).',
  `  소스와 규정 데이터: ${REPO_URL}`,
  '  포함된 오픈소스: Svelte (MIT), Galmuri 글꼴 (SIL OFL 1.1).',
  WORLD
    ? '  라이선스 전문은 월드 메뉴의 오픈소스 고지에 있습니다.'
    : '  라이선스 전문은 화면의 [설정 > 호봉에 대하여 > 오픈소스 고지]에 있습니다.',
  '-->',
].join('\n');
html = html.replace(doctypeRe, (doctype) => `${doctype.trim()}\n${banner}`);

// (5) 크기 예산: 업무망으로 옮기고 오래된 PC에서 처음 여는 파일이라 무게도 기능이다.
// 2026-12-05 기준 1,941.6 KiB(하루 새 +16%)에서 상한을 둔다. 넘으면 기능을 덜어 내거나 별도 산출물로
// 나누고, 상한을 올려야 하면 docs/PLAN.md '방향 재설정'에 근거를 남긴 뒤 이 값을 고친다.
const BUDGET_KIB = WORLD ? 8192 : 2048;
const sizeKib = Buffer.byteLength(html, 'utf8') / 1024;
if (sizeKib > BUDGET_KIB) {
  fail(
    `단일 HTML이 크기 예산을 넘었습니다: ${sizeKib.toFixed(1)} KiB > ${BUDGET_KIB} KiB. ` +
      "docs/PLAN.md의 '방향 재설정'을 보고 덜어 내거나 별도 산출물로 나눠 주세요.",
  );
}

writeFileSync(INDEX, html);
// (6) 내려받기용 사본
if (WORLD) {
  const output = fileURLToPath(new URL('../dist/', import.meta.url));
  copyFileSync(INDEX, join(output, 'world.html'));
  copyFileSync(INDEX, join(output, 'hobong-world.html'));
} else copyFileSync(INDEX, join(DIST, 'hobong.html'));

console.log(
  `[postbuild] 단일 HTML 확인 완료: ${WORLD ? 'world.html' : 'index.html'} (${sizeKib.toFixed(1)} KiB / 예산 ${BUDGET_KIB} KiB), CSP 적용`,
);
