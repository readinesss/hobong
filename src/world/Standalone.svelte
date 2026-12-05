<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { anim } from '../lib/app/anim.svelte.ts';
  import { readFileText } from '../lib/app/files.ts';
  import { characterRules as C } from '../lib/character/rules.ts';
  import { resolveLook } from '../lib/character/look.ts';
  import { LICENSE_NOTICES } from '../lib/licenses.ts';
  import WorldDialog from '../screens/home/WorldDialog.svelte';
  import {
    APPEARANCE_KEY,
    APPEARANCE_MAX_BYTES,
    appearanceOrDefault,
    characterLookOf,
    parseAppearance,
    type AppearanceDto,
  } from './appearance/contract.ts';

  function readAppearance() {
    try {
      return appearanceOrDefault(localStorage.getItem(APPEARANCE_KEY), C);
    } catch {
      return appearanceOrDefault(null, C);
    }
  }
  let dto = $state.raw<AppearanceDto>(readAppearance());
  const look = $derived(resolveLook(C, dto.appearance.form, 1, 'work', characterLookOf(dto)));
  let notice = $state('');
  let attempt = 0;

  onMount(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => anim.setReduced(motion.matches);
    sync();
    motion.addEventListener('change', sync);
    const storage = (event: StorageEvent) => {
      if (event.key === APPEARANCE_KEY || event.key === null) {
        attempt += 1;
        dto = readAppearance();
      }
    };
    window.addEventListener('storage', storage);
    return () => {
      motion.removeEventListener('change', sync);
      window.removeEventListener('storage', storage);
    };
  });

  async function choose(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const request = ++attempt;
    if (!file) return;
    try {
      const result = parseAppearance(await readFileText(file, APPEARANCE_MAX_BYTES), C);
      if (request !== attempt) return;
      if (!result.ok) throw new Error('invalid appearance');
      dto = result.value;
      notice = '이 여행의 호봉이 외형을 바꿨어요.';
    } catch {
      if (request === attempt) notice = '외형 파일을 읽지 못했어요. 지금 모습은 유지해요.';
    }
  }
</script>

{#snippet extraMenu()}
  <details class="stack">
    <summary>호봉이 외형 가져오기</summary>
    <p class="cap muted">외형 파일만 읽어요. 인사 기록과 보수 정보는 사용하지 않아요.</p>
    <label class="stack">
      외형 파일 선택 <input
        class="input"
        type="file"
        accept=".json,application/json"
        onchange={choose}
      />
    </label>
    <p class="cap muted">파일로 가져온 외형은 이번 실행에만 적용돼요.</p>
    <p role="status">{notice}</p>
  </details>
  <details class="stack">
    <summary>오픈소스 고지</summary>
    {#each LICENSE_NOTICES as license (license.name)}
      <details>
        <summary>{license.name} · {license.license}</summary>
        <pre>{license.text}</pre>
      </details>
    {/each}
  </details>
{/snippet}

<WorldDialog {look} standalone independent onclose={() => {}} {extraMenu} />
