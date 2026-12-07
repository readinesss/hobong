<script lang="ts">
  import released from '../../../data/world/community-release.json';
  import { downloadText } from '../../lib/app/files.ts';
  import { ACHIEVEMENTS, communitySubmission, readCommunity } from './community.ts';
  import { regionOf, type RegionId } from './region.ts';
  import type { Journey } from '../save/journey.ts';
  let { region, journey }: { region?: RegionId; journey: Journey | null } = $props();
  const entries = readCommunity(released.entries);
  let consent = $state(false);
  let notice = $state('');
  const submission = $derived(region ? communitySubmission(region, journey) : null);
  function exportShare() {
    if (!consent || !submission?.achievements.length) return;
    notice = downloadText(JSON.stringify(submission, null, 2), 'hobong-community-v1.json')
      ? '제출용 파일을 내려받았어요. 아직 누구에게도 전송하지 않았어요.'
      : '파일을 내려받지 못했어요.';
    consent = false;
  }
</script>

<details class="well stack">
  <summary>전국 호봉이 공동 업적</summary>
  <p class="cap muted">
    정기 업데이트에 포함된 공개 게임 업적이에요. 개인 이름·GPS·직급·급여·연가 없이 지역별 참여 수만
    공개하며, 3명 미만은 표시하지 않아요.
  </p>
  {#if entries.length}
    {#each entries as entry (entry.region + entry.achievement)}
      <div class="row">
        <span>
          {regionOf(entry.region)?.name} · {ACHIEVEMENTS.find((a) => a.id === entry.achievement)
            ?.name}
        </span><strong>{entry.count}명</strong>
      </div>
    {/each}
  {:else}
    <p class="cap">아직 공개된 공동 업적이 없어요.</p>
  {/if}
  <p class="cap">
    제출용 파일은 내가 선택한 플레이 지역과 게임 업적만 담아요. 운영자에게 직접 제출해야 하며 자동
    전송이나 자동 인증은 아직 지원하지 않아요.
  </p>
  {#if submission}
    <p class="cap">
      제출 예정: {regionOf(submission.region)?.name} · {submission.achievements.length}개 업적
    </p>
    <label class="row">
      <input type="checkbox" bind:checked={consent} />공개 집계 참여용 파일 생성에 동의
    </label>
    <button
      type="button"
      class="btn"
      disabled={!consent || !submission.achievements.length}
      onclick={exportShare}
    >
      게임 업적 제출용 파일 받기
    </button>
  {:else}
    <p class="cap">먼저 플레이 지역을 설정해 주세요.</p>
  {/if}
  <p class="cap" role="status">{notice}</p>
</details>
