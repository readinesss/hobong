/**
 * 호봉이와 놀기(#25): 눈이 포인터를 따라오고, 올리면 웃고, 누르면 쓰다듬기.
 *
 * 이 모듈은 "상태"만 정한다(그리기는 캐릭터 쪽: draw.ts 의 poseOf 가 PetPose 를 받아 그린다).
 *   gaze  눈 위치 {x,y} ∈ {-1,0,1}. 스프라이트 1px(=화면 scale px) 단위로 눈 부품만 민다.
 *         가로는 눈 중심에서 24px 넘게 벗어나면 그쪽으로, 16px 안으로 들어오면 가운데로(떨림 방지 이력 현상).
 *         세로는 60px/40px. 마우스가 4초 멈추거나 창 밖으로 나가면 정면으로 돌아온다.
 *   smile 마우스를 캐릭터 위에 올려 두면 웃는 눈(eyes-happy).
 *   hop   쓰다듬으면 폴짝: 몸이 1→2→2→1→0 px(스프라이트 px) 떠올랐다 내려온다. 260ms. 그림자는 땅에 남는다.
 *   heart 머리 오른쪽 위 효과 자리에서 하트가 1px 씩 5칸 떠오른다. 600ms.
 *   line  한마디(말풍선). 2.8초 보인 뒤 원래 말로 돌아간다. 낭독기에는 기존 aria-live 말풍선으로 알린다.
 *
 * 연타 방지
 *   - 폴짝은 450ms 안에 다시 시작하지 않는다(누른 것은 무시).
 *   - 한마디는 2.5초에 한 번만 바뀐다(그 사이 누르면 폴짝·하트만).
 *   - 8초 안에 6번 넘게 쓰다듬으면 "간지러워요! 조금 이따 해요" 하고 4초 동안 반응하지 않는다.
 *
 * 입력
 *   - 마우스: 눈 따라오기 + 올리면 웃음 + 누르면 쓰다듬기
 *   - 터치·펜: 누를 때만(쓰다듬기). 눈 따라오기·웃음 없음
 *   - 키보드: 대상이 <button> 이라 Enter·Space 의 click 으로 쓰다듬는다
 *   - 움직임 줄이기: 눈 따라오기·폴짝·떠오르는 하트를 끄고, 웃는 눈(모양 변화)과 한마디만 남긴다
 *
 * 수명·비용
 *   - 창 밖 여부는 core 의 env.inside 를 읽기만 한다(공용 상태를 고치지 않는다).
 *   - 눈 중심(eyeCenter)은 매 프레임 재지 않고 캐시한다: 크기(ResizeObserver)·스크롤·창 크기가 바뀔 때만 다시 잰다.
 *   - detach() 뒤에는 job 이 첫 줄에서 빠지고 onChange·onLine 을 더 부르지 않는다.
 */
import { env, startFx, wake } from './core.ts';
import { emitCue } from './cues.ts';

export interface PetPose {
  gaze: { x: -1 | 0 | 1; y: -1 | 0 | 1 };
  smile: boolean;
  /** 몸이 떠오른 높이(스프라이트 px) */
  hop: number;
  /** 하트가 떠오른 칸(0~4). 없으면 null */
  heart: number | null;
}

const HOP = [1, 2, 2, 1]; // 65ms 씩
const HOP_STEP = 65;
const HEART_STEP = 120;
const HEART_STEPS = 5;

export interface PettingOptions {
  /** 눈 중심(뷰포트 CSS px) */
  eyeCenter(): { x: number; y: number };
  /** 지금 눈이 따라와도 되는 눈인지(자는 눈 등은 안 된다) */
  canGaze(): boolean;
  /** 모습이 바뀌면 부른다(다시 그리기) */
  onChange(pose: PetPose): void;
  /** 한마디를 보여 줄 때·거둘 때(null) 부른다 */
  onLine(text: string | null): void;
  /** 한마디 묶음(data/lines.json 의 pet)과 지쳤을 때의 말(petTired) */
  lines: readonly string[];
  tiredLine: string;
  random?: () => number;
}

export interface PettingHandle {
  pose(): PetPose;
  pet(): boolean;
  detach(): void;
}

export function attachPetting(el: HTMLElement, options: PettingOptions): PettingHandle {
  const random = options.random ?? Math.random;
  const pose: PetPose = { gaze: { x: 0, y: 0 }, smile: false, hop: 0, heart: null };
  let hovering = false;
  let hopStart = -1e9;
  let heartStart = -1e9;
  let smileUntil = 0;
  let lastLine = -1e9;
  let lineTimer = 0;
  let tiredUntil = 0;
  let lastLineIndex = -1;
  const recent: number[] = [];
  let key = '';

  const emit = () => {
    const k = `${pose.gaze.x},${pose.gaze.y},${pose.smile},${pose.hop},${pose.heart}`;
    if (k !== key) {
      key = k;
      options.onChange(pose);
    }
  };

  let detached = false;
  let center: { x: number; y: number } | null = null;
  const invalidate = () => {
    center = null;
  };

  function updateGaze(now: number): void {
    const g = pose.gaze;
    if (
      !env.mouse ||
      !env.inside ||
      env.reduced ||
      !options.canGaze() ||
      now - env.lastMove > 4000
    ) {
      g.x = 0;
      g.y = 0;
      return;
    }
    center ??= options.eyeCenter();
    const dx = env.x - center.x;
    const dy = env.y - center.y;
    const ax = Math.abs(dx);
    if (g.x === 0 ? ax > 24 : ax > 16) g.x = dx > 0 ? 1 : -1;
    else g.x = 0;
    const ay = Math.abs(dy);
    if (g.y === 0 ? ay > 60 : ay > 40) g.y = dy > 0 ? 1 : -1;
    else g.y = 0;
  }

  /*
   * 눈·웃음은 포인터 이벤트가 올 때 그 자리에서 정한다(프레임 루프를 돌리지 않는다 — 마우스만 움직여서는 루프가 깨지 않게).
   * 눈이 옆을 보고 있으면 4.1초 뒤 한 번 다시 보아 정면으로 돌린다. 루프(job)는 폴짝·하트·쓰다듬은 뒤 웃음 동안에만 돈다.
   */
  let faceTimer = 0;
  const refresh = () => {
    if (detached) return;
    const now = performance.now();
    updateGaze(now);
    pose.smile = (hovering && env.mouse) || now < smileUntil;
    emit();
    window.clearTimeout(faceTimer);
    if (pose.gaze.x !== 0 || pose.gaze.y !== 0) faceTimer = window.setTimeout(refresh, 4100);
  };

  const job = (now: number): boolean => {
    if (detached) return false;
    updateGaze(now);
    const hopAt = Math.floor((now - hopStart) / HOP_STEP);
    pose.hop = !env.reduced && hopAt >= 0 && hopAt < HOP.length ? (HOP[hopAt] as number) : 0;
    const heartAt = Math.floor((now - heartStart) / HEART_STEP);
    pose.heart = !env.reduced && heartAt >= 0 && heartAt < HEART_STEPS ? heartAt : null;
    pose.smile = (hovering && env.mouse) || now < smileUntil;
    emit();
    // 폴짝·하트·쓰다듬은 뒤 웃음 동안에만 돈다
    return pose.hop !== 0 || pose.heart !== null || now < smileUntil;
  };

  function pet(): boolean {
    if (detached) return false;
    const now = performance.now();
    if (now < tiredUntil) return false;
    if (now - hopStart < 450) return false;
    while (recent.length && now - (recent[0] as number) > 8000) recent.shift();
    recent.push(now);
    const n = recent.length;
    hopStart = now;
    heartStart = now;
    smileUntil = now + 900;
    let line: string | null = null;
    if (recent.length > 6) {
      line = options.tiredLine;
      tiredUntil = now + 4000;
      recent.length = 0;
    } else if (now - lastLine >= 2500) {
      const pool = options.lines;
      if (pool.length > 0) {
        let i = Math.floor(random() * pool.length);
        if (i === lastLineIndex) i = (i + 1) % pool.length;
        lastLineIndex = i;
        line = pool[i] as string;
      }
    }
    emitCue('pet', { n, tired: line === options.tiredLine });
    if (line) {
      lastLine = now;
      options.onLine(line);
      window.clearTimeout(lineTimer);
      lineTimer = window.setTimeout(() => {
        if (!detached) options.onLine(null);
      }, 2800);
    }
    wake(job);
    return true;
  }

  const move = () => refresh();
  const enter = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    hovering = true;
    refresh();
  };
  const leave = () => {
    hovering = false;
    refresh();
  };
  const click = () => {
    pet();
  };

  const ctl = new AbortController();
  startFx().addEventListener('abort', () => ctl.abort(), { once: true });
  const { signal } = ctl;
  const passive = { passive: true, signal };
  window.addEventListener('pointermove', move, passive);
  // 창 밖으로 나가면(core 가 env.inside=false 로 둔다) 정면으로 돌아오도록 한 번 깨운다
  document.addEventListener('pointerout', move, passive);
  window.addEventListener('scroll', invalidate, { passive: true, capture: true, signal });
  window.addEventListener('resize', invalidate, passive);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(invalidate) : null;
  ro?.observe(el);
  el.addEventListener('pointerenter', enter, passive);
  el.addEventListener('pointerleave', leave, passive);
  el.addEventListener('click', click, { signal });

  return {
    pose: () => pose,
    pet,
    detach() {
      detached = true;
      ctl.abort();
      ro?.disconnect();
      window.clearTimeout(lineTimer);
      window.clearTimeout(faceTimer);
    },
  };
}
