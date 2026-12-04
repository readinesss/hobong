<script lang="ts">
  import { onMount } from 'svelte';
  import { clock } from '../../lib/app/clock.svelte.ts';
  import { life } from '../../lib/app/life.svelte.ts';
  import { downloadText } from '../../lib/app/files.ts';
  import {
    bond,
    emptyLife,
    emptyWork,
    lifeForm,
    readLife,
    recordWork,
    ROLE_NAMES,
    ROLES,
    ROUTE_NAMES,
    ROUTES,
    workMinutes,
    type WorkRecord,
  } from '../../lib/character/life.ts';
  import { resolveLook, type Look } from '../../lib/character/look.ts';
  import { characterRules } from '../../lib/character/rules.ts';
  import Modal from '../../lib/ui/Modal.svelte';
  import PixelNestBackground from '../../lib/ui/PixelNestBackground.svelte';
  import Sprite from '../../lib/ui/Sprite.svelte';
  import NestDialog from './NestDialog.svelte';
  import GameDialog from './GameDialog.svelte';

  let { onclose, careerLook }: { onclose: () => void; careerLook?: Look } = $props();
  let work = $state<WorkRecord>(emptyWork());
  let editing = $state(false);
  let step = $state(0);
  let message = $state('');
  let nesting = $state(false);
  let playing = $state(false);
  let showCareer = $state(true);
  let replacement = $state<string | null>(null);
  let erase = $state(false);
  const data = $derived(life.value);
  const commonLook = $derived(resolveLook(characterRules, lifeForm(data.days.length), 1, 'off'));
  const look = $derived(showCareer && careerLook ? careerLook : commonLook);
  const minutes = $derived(workMinutes({ ...work, rest: work.rest ?? null }));
  const todayDone = $derived(data.days.includes(clock.today));

  onMount(() => life.load());

  function begin(newRecord: boolean) {
    work = newRecord ? emptyWork() : { ...(data.current ?? emptyWork()) };
    editing = true;
    step = 0;
    message = '편한 만큼만 알려 주세요. 빈칸은 미확인으로 남아요.';
  }

  function save() {
    const next = recordWork(data, {
      ...work,
      rest: work.rest ?? null,
      pay: work.pay ?? null,
      leave: work.leave ?? null,
      payday: work.payday ?? null,
    });
    if (!next || !life.set(next)) {
      message = '입력값이나 기록 한도를 확인해 주세요. 기존 기록은 유지했어요.';
      return;
    }
    editing = false;
    message = '우리의 일터 기록을 남겼어요.';
  }

  function care(action: string) {
    const already = todayDone;
    const next = bond(data, clock.today);
    if (next !== data && !life.set(next)) {
      message = '기록을 남기지 못했어요.';
      return;
    }
    message = already ? '오늘의 추억은 이미 있어요. 함께하는 시간은 언제나 좋아요!' : action;
  }

  async function restore(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || file.size > 600_000) {
      message = '파일 크기를 확인해 주세요.';
      return;
    }
    try {
      const raw = await file.text();
      if (!readLife(raw)) {
        message = '지원하지 않는 생활 기록이에요. 기존 기록을 유지했어요.';
        return;
      }
      replacement = raw;
    } catch {
      message = '파일을 읽지 못했어요.';
    }
  }
</script>

<Modal title="호봉이와 나의 생활" icon="icon-heart" {onclose} wide>
  <div class="stack wide life">
    <div class="scene">
      <PixelNestBackground />
      <Sprite {look} scale={3} animate={false} label="나의 호봉이" />
      <p class="note">오늘도 함께해요!</p>
    </div>
    <p class="cap muted">직업과 관계없이 같은 생활 성장 기회를 누려요. 실제 인사계산과 별도예요.</p>
    <div class="row wrap">
      <span class="tag blue">생활의 깃 · {data.days.length}일</span>
      <span>{commonLook.form.name}</span>
      {#if careerLook}
        <button type="button" class="btn small" onclick={() => (showCareer = !showCareer)}>
          {showCareer ? '생활 모습 보기' : '기존 공직 모습 보기'}
        </button>
      {/if}
    </div>
    <p class="cap">교감한 날마다 한 칸씩 성장해요. 1·7·30·60일에 새로운 모습이 열려요.</p>
    <div class="btn-row wrap">
      <button type="button" class="btn" onclick={() => care('따뜻한 마음을 나눴어요!')}>
        교감
      </button>
      <button type="button" class="btn" onclick={() => care('함께 쉬어 가요!')}>휴식</button>
      <button type="button" class="btn" onclick={() => care('함께 배웠어요!')}>학습</button>
      <button type="button" class="btn" onclick={() => care('즐거운 추억이에요!')}>놀이</button>
      <button type="button" class="btn" onclick={() => (nesting = true)}>둥지와 도감</button>
      <button type="button" class="btn" onclick={() => (playing = true)}>미니게임</button>
    </div>
    {#if life.status !== 'saved'}
      <div class="note warn stack">
        <p>
          {life.status === 'blocked'
            ? '지원하지 않는 저장본이에요. 덮어쓰지 않아요.'
            : life.status === 'conflict'
              ? '다른 탭의 기록과 달라 저장하지 않았어요. 현재 탭의 기록을 내려받아 주세요.'
              : '이 탭에만 남아 있어요. 닫기 전에 저장하거나 내려받아 주세요.'}
        </p>
        <button type="button" class="btn small" onclick={() => life.retry()}>
          생활 기록 다시 저장
        </button>
      </div>
    {/if}
    {#if editing}
      <fieldset class="stack">
        <legend>나의 일터 만들기 · {step + 1}/3</legend>
        {#if step === 0}
          <label class="stack">
            직업
            <select bind:value={work.role} class="input">
              {#each ROLES as role (role)}
                <option value={role}>{ROLE_NAMES[role]}</option>
              {/each}
            </select>
          </label>
          {#if work.role === 'civil'}
            <label class="stack">
              입직 경로
              <select bind:value={work.route} class="input">
                {#each ROUTES as route (route)}
                  <option value={route}>{ROUTE_NAMES[route]}</option>
                {/each}
              </select>
            </label>
          {/if}
          <label class="stack">
            호칭 <input class="input" bind:value={work.title} maxlength="40" />
          </label>
          <label class="stack">
            직렬·직류·담당 직무 (직접 기록)
            <input class="input" bind:value={work.field} maxlength="80" />
          </label>
        {:else if step === 1}
          <label class="stack">
            시작일 <input class="input" type="date" bind:value={work.start} />
          </label>
          <label class="stack">
            종료일 <input class="input" type="date" bind:value={work.end} />
          </label>
          <label class="stack">
            출근 <input class="input" type="time" bind:value={work.workStart} />
          </label>
          <label class="stack">
            퇴근 <input class="input" type="time" bind:value={work.workEnd} />
          </label>
          <label class="stack">
            휴게시간 (분)
            <input class="input" type="number" min="0" max="1440" bind:value={work.rest} />
          </label>
          <p>순 근무시간: {minutes === null ? '미확인' : `${minutes}분`}</p>
          <p class="cap muted">
            퇴근이 출근보다 이르면 다음 날로 계산해요. 실제 근로시간의 판정은 아니에요.
          </p>
        {:else}
          <label class="stack">
            급여 단위
            <select class="input" bind:value={work.payUnit}>
              <option value="month">월급</option>
              <option value="hour">시급</option>
              <option value="day">일급</option>
              <option value="year">연봉</option>
            </select>
          </label>
          <label class="stack">
            실제 계약 급여 (원)
            <input class="input" type="number" min="0" max="1000000000" bind:value={work.pay} />
          </label>
          <label class="stack">
            급여일
            <input class="input" type="number" min="1" max="31" bind:value={work.payday} />
          </label>
          <label class="stack">
            실제 남은 휴가 (분)
            <input class="input" type="number" min="0" max="10000000" bind:value={work.leave} />
          </label>
          <p class="cap muted">
            사용자 기록이에요. 법정 권리 또는 기존 공무원 연가를 변경하지 않아요.
          </p>
        {/if}
        <div class="btn-row wrap">
          {#if step > 0}
            <button type="button" class="btn" onclick={() => (step -= 1)}>이전</button>
          {/if}
          {#if step < 2}
            <button type="button" class="btn primary" onclick={() => (step += 1)}>
              다음·건너뛰기
            </button>
          {:else}
            <button type="button" class="btn primary" onclick={save}>기록 확인 및 적용</button>
          {/if}
          <button type="button" class="btn" onclick={() => (editing = false)}>취소</button>
        </div>
      </fieldset>
    {:else}
      <fieldset class="stack">
        <legend>현재 일터</legend>
        {#if data.current}
          <p>{ROLE_NAMES[data.current.role]} · {data.current.title || '호칭 미정'}</p>
          <p>{data.current.field || '직무 미확인'}</p>
          {#if data.current.role === 'civil'}
            <p>{ROUTE_NAMES[data.current.route]}</p>
          {/if}
          <p>{data.current.start || '시작일 미확인'} ~ {data.current.end || '종료일 미확인'}</p>
          <p>
            급여: {data.current.pay === null ? '미확인' : data.current.pay.toLocaleString() + '원'}
          </p>
          <p>휴가: {data.current.leave === null ? '미확인' : data.current.leave + '분'}</p>
        {:else}
          <p>아직 정하지 않았어요. 먼저 놀아도 좋아요.</p>
        {/if}
        <div class="btn-row wrap">
          <button type="button" class="btn primary" onclick={() => begin(false)}>
            근무조건 설정
          </button>
          <button type="button" class="btn" onclick={() => begin(true)}>새로운 일터</button>
        </div>
      </fieldset>
      {#if data.history.length}
        <details>
          <summary>이전 일터·조건 기록 ({data.history.length})</summary>
          {#each data.history as record, i (i)}
            <p>
              {ROLE_NAMES[record.role]} · {record.title || '호칭 미정'} · {record.start || '미확인'}
            </p>
          {/each}
        </details>
      {/if}
    {/if}
    <p role="status">{message}</p>
    <details>
      <summary>생활 기록 백업·관리</summary>
      <p class="cap muted">
        이 기록은 임용정보 패키지와 별도예요. 급여 등 입력한 값이 포함된 로컬 파일이에요.
      </p>
      <div class="btn-row wrap">
        <button
          type="button"
          class="btn"
          onclick={() => {
            message = downloadText(JSON.stringify(data), 'hobong-life.json')
              ? '생활 기록을 내려받았어요.'
              : '내려받지 못했어요.';
          }}
        >
          생활 기록 내려받기
        </button>
      </div>
      <label class="stack">
        생활 기록 불러오기 <input type="file" accept=".json" onchange={restore} />
      </label>
      {#if replacement !== null}
        <p class="note warn">현재 생활 기록을 대체해요. 먼저 백업해 주세요.</p>
        <button
          type="button"
          class="btn"
          onclick={() => {
            const next = replacement === null ? null : readLife(replacement);
            if (next && life.set(next)) replacement = null;
          }}
        >
          확인 후 불러오기
        </button>
        <button type="button" class="btn" onclick={() => (replacement = null)}>
          불러오기 취소
        </button>
      {/if}
      <button type="button" class="btn" onclick={() => (erase = !erase)}>생활 기록 삭제</button>
      {#if erase}
        <p class="note warn">생활 성장과 일터 기록만 지워요. 임용정보와 둥지는 유지해요.</p>
        <button
          type="button"
          class="btn"
          onclick={() => {
            if (life.set(emptyLife())) erase = false;
          }}
        >
          생활 기록 삭제 확인
        </button>
      {/if}
    </details>
  </div>
</Modal>
{#if nesting}
  <NestDialog {look} onclose={() => (nesting = false)} />
{/if}
{#if playing}
  <GameDialog {look} onclose={() => (playing = false)} />
{/if}

<style>
  .life {
    min-width: 0;
  }
  .scene {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    display: grid;
    justify-items: center;
    padding: 12px;
    background: var(--stage);
    box-shadow: var(--frame);
  }
  fieldset {
    min-width: 0;
    border: 1px solid var(--ink-2);
    padding: 8px;
  }
  input,
  select {
    min-width: 0;
    width: 100%;
  }
</style>
