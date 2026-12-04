<script lang="ts">
  import { app } from '../../lib/app/state.svelte.ts';
  import { prefs, parsePrefs } from '../../lib/app/prefs.svelte.ts';
  import { life } from '../../lib/app/life.svelte.ts';
  import { downloadText } from '../../lib/app/files.ts';
  import { readLife } from '../../lib/character/life.ts';
  import {
    ARCHIVE_KEYS,
    ARCHIVE_MAX,
    captureArchive,
    inspectArchive,
    restoreEmptySlots,
    type RecoveryArchive,
  } from '../../lib/store/recovery-archive.ts';

  let candidate = $state<RecoveryArchive | null>(null);
  let message = $state('');
  let confirmed = $state(false);

  function download() {
    try {
      const archive = captureArchive(localStorage);
      const raw = JSON.stringify(archive);
      if (raw.length > ARCHIVE_MAX) {
        message = '전체 기록이 너무 커요. 기존 개별 패키지를 보관해 주세요.';
        return;
      }
      message = downloadText(raw, 'hobong-recovery.json')
        ? '저장된 원본 기록을 내려받기 시작했어요. 파일을 확인해 주세요.'
        : '파일을 내려받지 못했어요.';
    } catch {
      message = '저장소를 읽지 못했어요. 현재 화면의 개별 패키지를 내려받아 주세요.';
    }
  }

  async function pick(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    candidate = null;
    confirmed = false;
    if (!file || file.size > ARCHIVE_MAX) return;
    try {
      const raw = inspectArchive(await file.text());
      if (!raw) {
        message = '지원하지 않는 복구 파일이에요.';
        return;
      }
      const hr = raw.slots['hobong.data'];
      const living = raw.slots['hobong.life.v1'];
      const pref = raw.slots['hobong.prefs'];
      // Existing data parser remains the authority. Unknown preference keys are not silently dropped.
      if (
        (hr !== null && !app.inspect(hr).ok) ||
        (living !== null && !readLife(living)) ||
        (pref !== null && !validPrefs(pref))
      ) {
        message = '현재 버전에서 읽을 수 없는 기록이 있어요. 원본 파일을 보관해 주세요.';
        return;
      }
      candidate = raw;
      message = '원본 복구 파일을 확인했어요. 다른 기록이 있는 곳에는 덮어쓰지 않아요.';
    } catch {
      message = '파일을 읽지 못했어요.';
    }
  }

  function validPrefs(raw: string): boolean {
    try {
      const parsed = JSON.parse(raw);
      return (
        parsed !== null &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        Object.keys(parsed).every((key) =>
          Object.prototype.hasOwnProperty.call(parsePrefs(raw), key),
        )
      );
    } catch {
      return false;
    }
  }

  function restore() {
    if (
      !candidate ||
      !confirmed ||
      app.data ||
      life.status !== 'saved' ||
      prefs.saveState !== 'saved'
    ) {
      message = '다른 탭을 닫고 미저장 기록이 없는 빈 기기의 시작 화면에서 시도해 주세요.';
      return;
    }
    const result = restoreEmptySlots(localStorage, candidate);
    if (result === 'restored') {
      message = '원본 저장값을 확인했어요. 새로 고침해 주세요.';
      window.location.reload();
    } else {
      message =
        result === 'conflict'
          ? '다른 기록이 있어 덮어쓰지 않았어요.'
          : '복사가 중단됐어요. 원본 파일을 보관하고 같은 파일로 다시 시도해 주세요.';
    }
  }
</script>

<details class="stack">
  <summary>전체 기기 복구 파일 (고급)</summary>
  <p class="cap muted">
    인사·생활·둥지·배치 및 복구 보관본의 저장 원문을 한 파일에 담아요. 미저장 초안은 개별 패키지로
    별도 보관해 주세요. 암호화되지 않아요.
  </p>
  <button type="button" class="btn" onclick={download}>전체 저장 기록 내려받기</button>
  {#if !app.data}
    <label class="stack">
      전체 복구 파일 선택 <input type="file" accept=".json" onchange={pick} />
    </label>
    {#if candidate}
      <p>
        복구 대상 {ARCHIVE_KEYS.filter((key) => candidate?.slots[key] !== null).length}개 저장 항목
      </p>
      <label class="row">
        <input type="checkbox" bind:checked={confirmed} /> 다른 탭을 모두 닫았고 원본 파일을 보관했어요.
      </label>
      <button type="button" class="btn" disabled={!confirmed} onclick={restore}>
        빈 기기에 복구
      </button>
    {/if}
  {:else}
    <p class="cap muted">복구는 기존 인사정보가 없는 새 기기의 생활 화면에서만 할 수 있어요.</p>
  {/if}
  <p role="status">{message}</p>
</details>
