/**
 * 홈 상태창 무대의 배경 시차(#25).
 *
 * 무대(.stage) 뒤에 도트 배경 세 겹을 깔고, 마우스 위치에 따라 겹마다 다른 거리만큼 정수 px 로 민다.
 *   구름(먼 곳)  가로 최대 4px · 세로 1px
 *   청사 지붕선  가로 최대 2px · 세로 1px
 *   땅의 풀 점   가로 최대 1px
 * 호봉이·말풍선은 움직이지 않는다(초점). 마우스 반대쪽으로 밀려 "들여다보는" 느낌을 준다.
 *
 * - 도트 크기는 캐릭터와 같은 배율(scale, 4 또는 5)로 그린다.
 * - 따라가는 값은 부드럽게 좁혀 가되 transform 에는 정수 px 만 쓴다(1px 씩 또각또각 움직인다).
 *   값이 바뀔 때만 style 을 쓰고, 다 따라가면 루프에서 빠진다.
 * - 마우스가 아니면(터치·펜) 0 으로 돌아가고, 움직임 줄이기면 0 에 고정한다.
 * - 무대가 화면 밖이면(IntersectionObserver) 계산하지 않는다.
 * - 층은 aria-hidden, pointer-events: none. 무대에 isolation 을 줘 z-index:-1 이 무대 밖으로 새지 않게 한다.
 */
import { env, sleep, startFx, wake } from './core.ts';

interface Layer {
  /** 화면에 놓이는 겹(그림은 배경 그림으로 — 무대 안의 <canvas> 는 호봉이 하나뿐이게) */
  el: HTMLDivElement;
  /** 그리는 곳(문서에 붙이지 않는다) */
  canvas: HTMLCanvasElement;
  maxX: number;
  maxY: number;
  x: number;
  y: number;
  shownX: number;
  shownY: number;
}

const PAD = 4; // 층을 무대보다 사방 4px 크게 그려 밀어도 가장자리가 비지 않게

function themeColors(dark: boolean) {
  return dark
    ? { cloud: 'rgba(148,176,194,0.22)', city: '#4d6079', window: '#566c86', tuft: '#34445a' }
    : { cloud: 'rgba(244,244,244,0.75)', city: '#bcd2df', window: '#cfe0ea', tuft: '#93b0c2' };
}

// 결정적인 의사 난수(그릴 때마다 같은 배경)
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const CLOUD = ['..xxx...', '.xxxxxx.', 'xxxxxxxx'];
const CLOUD_S = ['.xx..', 'xxxxx'];

function drawLayers(stage: HTMLElement, layers: Layer[], scale: number, groundPx: number): void {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  const c = themeColors(dark);
  const w = stage.clientWidth + PAD * 2;
  const h = stage.clientHeight + PAD * 2;
  const cols = Math.ceil(w / scale);
  const rows = Math.ceil(h / scale);
  const horizon = Math.floor((h - PAD - groundPx) / scale); // 땅이 시작하는 도트 줄
  for (const layer of layers) {
    const cv = layer.canvas;
    cv.width = cols;
    cv.height = rows;
    layer.el.style.width = `${cols * scale}px`;
    layer.el.style.height = `${rows * scale}px`;
  }
  const [clouds, city, tufts] = layers.map((l) => l.canvas.getContext('2d'));
  if (!clouds || !city || !tufts) return;
  const r = rng(25);

  // 구름: 위쪽 1/3 에 서너 개
  clouds.fillStyle = c.cloud;
  const count = Math.max(2, Math.round(cols / 22));
  for (let i = 0; i < count; i += 1) {
    const shape = i % 2 ? CLOUD_S : CLOUD;
    const x0 = Math.round(((i + 0.3 + r() * 0.4) / count) * cols) - 4;
    const y0 = 2 + Math.round(r() * Math.max(1, horizon / 3 - 3));
    shape.forEach((row, y) =>
      [...row].forEach((ch, x) => ch === 'x' && clouds.fillRect(x0 + x, y0 + y, 1, 1)),
    );
  }

  // 청사 지붕선: 지평선 위로 낮은 건물들. 가운데(호봉이 뒤)는 비워 둔다.
  const mid = cols / 2;
  let x = 0;
  while (x < cols) {
    const bw = 3 + Math.floor(r() * 5);
    const bh = 2 + Math.floor(r() * 5);
    const center = Math.abs(x + bw / 2 - mid) < 7;
    if (!center) {
      city.fillStyle = c.city;
      city.fillRect(x, horizon - bh, bw, bh);
      // 창문 한 줄
      city.fillStyle = c.window;
      for (let wx = x + 1; wx < x + bw - 1; wx += 2) city.fillRect(wx, horizon - bh + 1, 1, 1);
    }
    x += bw + (r() < 0.3 ? 1 : 0);
  }

  // 땅의 풀 점
  tufts.fillStyle = c.tuft;
  for (let tx = 1; tx < cols - 1; tx += 3 + Math.floor(r() * 5)) {
    const ty = horizon + 1 + Math.floor(r() * Math.max(1, rows - horizon - 3));
    tufts.fillRect(tx, ty, 1, 1);
    if (r() < 0.5) tufts.fillRect(tx + 1, ty - 1, 1, 1);
  }
  // 작은 그림(무대 한 칸 = 도트 한 칸)을 배경으로 scale 배 키워 붙인다(CSP img-src data: 안)
  for (const layer of layers) {
    layer.el.style.backgroundImage = `url(${layer.canvas.toDataURL()})`;
    layer.el.style.backgroundSize = `${cols * scale}px ${rows * scale}px`;
  }
}

export interface ParallaxHandle {
  detach(): void;
  redraw(): void;
  offsets(): { x: number; y: number }[];
}

export function attachParallax(stage: HTMLElement, getScale: () => number): ParallaxHandle {
  const box = document.createElement('div');
  box.className = 'fx-parallax';
  box.setAttribute('aria-hidden', 'true');
  const specs: [number, number][] = [
    [4, 1],
    [2, 1],
    [1, 0],
  ];
  const layers: Layer[] = specs.map(([maxX, maxY]) => {
    const canvas = document.createElement('canvas');
    const el = document.createElement('div');
    box.append(el);
    return { el, canvas, maxX, maxY, x: 0, y: 0, shownX: 0, shownY: 0 };
  });
  stage.classList.add('fx-stage');
  stage.prepend(box);

  let visible = true;
  const io = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
  });
  io.observe(stage);

  // ResizeObserver also delivers an initial notification, and several layout
  // changes can report the same raster dimensions. Avoid rebuilding identical
  // canvases and serializing three identical data URLs.
  let rasterKey = '';
  const redraw = () => {
    const scale = getScale();
    const theme = document.documentElement.getAttribute('data-theme') === 'dark';
    const key = `${stage.clientWidth}:${stage.clientHeight}:${scale}:${theme}`;
    if (key === rasterKey) return;
    drawLayers(stage, layers, scale, 27);
    rasterKey = key;
  };
  redraw();
  const ro = new ResizeObserver(() => {
    invalidate();
    redraw();
  });
  ro.observe(stage);
  const mo = new MutationObserver(() => redraw());
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  let detached = false;
  // 무대 사각형은 크기·스크롤이 바뀔 때만 다시 잰다(매 프레임 getBoundingClientRect 하지 않는다)
  let rect: DOMRect | null = null;
  const invalidate = () => {
    rect = null;
  };
  /** 마우스를 따라가는 중인가(움직임 줄이기·터치·창 밖·가려짐이면 아니다: 층은 가운데로 돌아간다) */
  const tracking = () => visible && env.mouse && env.inside && !env.reduced;
  /** 층이 모두 가운데에 서 있는가(job 이 멈추는 기준과 같은 0.05 px) */
  const atRest = () =>
    layers.every((l) => Math.abs(l.x) <= 0.05 && Math.abs(l.y) <= 0.05 && !l.shownX && !l.shownY);
  const job = (now: number, dt: number): boolean => {
    if (detached) return false;
    let nx = 0;
    let ny = 0;
    const follow = tracking();
    if (follow) {
      const r = (rect ??= stage.getBoundingClientRect());
      nx = Math.max(-1, Math.min(1, (env.x - (r.left + r.width / 2)) / (innerWidth / 2)));
      ny = Math.max(-1, Math.min(1, (env.y - (r.top + r.height / 2)) / (innerHeight / 2)));
    }
    const k = 1 - Math.exp(-dt / 90); // 약 0.1초에 2/3 따라감
    let settled = true;
    for (const l of layers) {
      const tx = -nx * l.maxX;
      const ty = -ny * l.maxY;
      l.x += (tx - l.x) * k;
      l.y += (ty - l.y) * k;
      const sx = Math.round(l.x);
      const sy = Math.round(l.y);
      if (sx !== l.shownX || sy !== l.shownY) {
        l.shownX = sx;
        l.shownY = sy;
        l.el.style.transform = sx || sy ? `translate(${sx}px, ${sy}px)` : '';
      }
      if (Math.abs(tx - l.x) > 0.05 || Math.abs(ty - l.y) > 0.05) settled = false;
    }
    // 따라가는 동안은 마지막 움직임 뒤 0.12초까지 기다린다(다음 움직임과 이어지게)
    return !settled || (follow && now - env.lastMove < 120);
  };

  // 따라갈 것도, 가운데로 돌아올 것도 없으면 깨우지 않는다. 움직임 줄이기·터치에서 포인터 사건마다
  // 0.12초씩 빈 프레임을 돌리지 않게 한다(끝난 미니게임 뒤에서 프레임이 돌던 원인, PLAN P1-4)
  const move = () => {
    if (visible && !detached && (tracking() || !atRest())) wake(job);
  };
  const ctl = new AbortController();
  startFx().addEventListener('abort', () => ctl.abort(), { once: true });
  const { signal } = ctl;
  const passive = { passive: true, signal };
  window.addEventListener('pointermove', move, passive);
  window.addEventListener('pointerdown', move, passive);
  document.addEventListener('pointerout', move, passive); // 창 밖으로 나가면 가운데로 돌아오게
  window.addEventListener('scroll', invalidate, { passive: true, capture: true, signal });
  window.addEventListener('resize', invalidate, passive);

  return {
    detach() {
      detached = true;
      sleep(job);
      ctl.abort();
      io.disconnect();
      ro.disconnect();
      mo.disconnect();
      box.remove();
      stage.classList.remove('fx-stage');
    },
    redraw,
    offsets: () => layers.map((l) => ({ x: l.shownX, y: l.shownY })),
  };
}
