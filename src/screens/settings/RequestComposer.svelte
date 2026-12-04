<script lang="ts">
  import { copyText } from '../../lib/app/files.ts';
  import { APP_VERSION } from '../../lib/app/state.svelte.ts';
  import { CONTACT_EMAIL, mailtoHref } from '../../lib/site.ts';

  const categories = ['기능 제안', '오류 신고', '개선 요청', '기타 문의'] as const;
  let category = $state<(typeof categories)[number]>('기능 제안');
  let title = $state('');
  let content = $state('');
  let includeVersion = $state(false);
  let message = $state('');
  const subject = $derived('[호봉이] [' + category + '] ' + title.trim().replace(/[\r\n]/g, ' '));
  const body = $derived(content.trim() + (includeVersion ? '\n\n---\n호봉 ' + APP_VERSION : ''));
  const valid = $derived(title.trim().length > 0 && content.trim().length > 0);
  const href = $derived(CONTACT_EMAIL && valid ? mailtoHref(CONTACT_EMAIL, subject, body) : null);

  async function copy(value: string) {
    message = (await copyText(value))
      ? '복사했어요.'
      : '복사하지 못했어요. 직접 선택해 복사해 주세요.';
  }
</script>

<div class="stack wide">
  {#if CONTACT_EMAIL}
    <p>받는 주소: <span class="address">{CONTACT_EMAIL}</span></p>
    <label class="stack">
      요청 종류
      <select class="input" aria-label="요청 종류" bind:value={category}>
        {#each categories as item (item)}
          <option value={item}>{item}</option>
        {/each}
      </select>
    </label>
    <label class="stack">
      요청 제목
      <input class="input" maxlength="100" bind:value={title} />
    </label>
    <label class="stack">
      요청 내용
      <textarea class="input" rows="5" maxlength="2000" bind:value={content}></textarea>
    </label>
    <label class="row">
      <input type="checkbox" bind:checked={includeVersion} /> 앱 버전 첨부
    </label>
    <p class="cap muted">
      인사·급여·소속 정보와 명세서는 자동 첨부하지 않아요. 개인정보는 적지 않아도 돼요.
    </p>
    <details>
      <summary>메일 미리보기</summary>
      <p>{subject}</p>
      <pre>{body}</pre>
    </details>
    <div class="btn-row wrap">
      {#if href}
        <a class="btn primary" {href}>메일 앱에서 작성</a>
      {/if}
      <button
        type="button"
        class="btn"
        disabled={!valid}
        onclick={() => copy(subject + '\n\n' + body)}
      >
        제목·내용 복사
      </button>
      <button type="button" class="btn" onclick={() => copy(CONTACT_EMAIL ?? '')}>
        문의 주소 복사
      </button>
    </div>
    <p class="cap muted">
      직접 메일 앱에서 확인하고 보내 주세요. 호봉이가 자동으로 발송하거나 요청을 저장하지 않아요.
    </p>
    <p role="status">{message}</p>
  {:else}
    <p>문의 주소를 준비하고 있어요. 앱에서 자동으로 전송하지 않아요.</p>
  {/if}
</div>

<style>
  .address {
    overflow-wrap: anywhere;
    user-select: all;
  }
  pre {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
