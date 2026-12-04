<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { canvasToBlob, copyImage, downloadBlob } from '../../lib/app/files.ts';
  import Modal from '../../lib/ui/Modal.svelte';
  import RequestComposer from './RequestComposer.svelte';

  let open = $state(false);
  let captureBusy = $state(false);
  let attachment = $state<Blob | null>(null);
  let preview = $state('');
  let message = $state('');
  let reviewed = $state(false);
  let stream: MediaStream | null = null;
  let generation = 0;

  function clear() {
    if (preview) URL.revokeObjectURL(preview);
    attachment = null;
    preview = '';
    reviewed = false;
  }
  function setImage(blob: Blob) {
    clear();
    attachment = blob;
    preview = URL.createObjectURL(blob);
    message = '첨부할 화면을 확인해 주세요. 아직 어디에도 보내지 않았어요.';
  }
  function stop() {
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    document.documentElement.removeAttribute('data-contact-capture');
  }
  function close() {
    generation += 1;
    stop();
    clear();
    captureBusy = false;
    open = false;
    message = '';
  }
  onDestroy(close);

  async function capture() {
    if (captureBusy) return;
    if (!navigator.mediaDevices?.getDisplayMedia) {
      message =
        '이 브라우저에서는 화면 캡처를 지원하지 않아요. 캡처한 이미지 파일을 선택해 주세요.';
      return;
    }
    captureBusy = true;
    const attempt = ++generation;
    let video: HTMLVideoElement | null = null;
    let captured: MediaStream | null = null;
    try {
      captured = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      if (attempt !== generation) return;
      stream = captured;
      document.documentElement.setAttribute('data-contact-capture', '');
      await tick();
      video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.srcObject = captured;
      await video.play();
      await new Promise<void>((resolve) => setTimeout(resolve, 250));
      if (attempt !== generation) return;
      if (!video.videoWidth || !video.videoHeight) throw new Error('empty frame');
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1920 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
      captured.getTracks().forEach((track) => track.stop());
      const blob = await canvasToBlob(canvas);
      if (!blob) throw new Error('capture failed');
      if (attempt === generation) setImage(blob);
    } catch {
      if (attempt === generation)
        message = '캡처하지 못했어요. 화면 캡처 파일을 직접 선택할 수 있어요.';
    } finally {
      captured?.getTracks().forEach((track) => track.stop());
      if (video) {
        video.pause();
        video.srcObject = null;
      }
      if (attempt === generation) {
        stop();
        captureBusy = false;
      }
    }
  }

  function choose(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (
      !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
      file.size > 8 * 1024 * 1024
    ) {
      message = '8MB 이하 PNG, JPG, WebP 이미지를 선택해 주세요.';
      return;
    }
    setImage(file);
  }
  function download() {
    if (!attachment || !reviewed) return;
    const ext =
      attachment.type === 'image/jpeg' ? 'jpg' : attachment.type === 'image/webp' ? 'webp' : 'png';
    message = downloadBlob(attachment, 'hobong-screen.' + ext)
      ? '이미지를 내려받았어요. 메일에 직접 첨부해 주세요.'
      : '내려받지 못했어요.';
  }
</script>

<button
  type="button"
  class="btn primary contact-float no-print"
  id="developer-contact"
  class:contact-open={open}
  onclick={() => (open = true)}
>
  개발자에게 문의
</button>
{#if open}
  <Modal title="개발자에게 문의" icon="icon-mail" onclose={close} wide>
    <div class="stack wide contact-capture">
      <p>
        불편한 점이나 개선 아이디어를 알려 주세요. 업무망에서는 인터넷 연결이 필요 없는 복사·파일
        저장을 이용할 수 있어요.
      </p>
      <fieldset class="stack">
        <legend>현재 화면 보내기 (선택)</legend>
        <p class="cap muted">
          브라우저에서 호봉이 탭 또는 창을 직접 선택해 주세요. 이름·소속·금액 등 민감한 정보가
          보이는지 미리보기에서 확인하세요.
        </p>
        <button type="button" class="btn" disabled={captureBusy} onclick={capture}>
          {captureBusy ? '화면 선택 중…' : '현재 화면 캡처'}
        </button>
        <label class="stack">
          캡처 이미지 파일 선택
          <input
            class="input"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onchange={choose}
            disabled={captureBusy}
          />
        </label>
        {#if preview}
          <img src={preview} alt="첨부 예정 화면 미리보기" />
          <label class="row">
            <input type="checkbox" bind:checked={reviewed} />
            이름·소속·금액 등 민감정보가 없는지 확인했어요.
          </label>
          <button type="button" class="btn" disabled={!reviewed} onclick={download}>
            이미지 내려받기
          </button>
          <div class="btn-row wrap">
            <button
              type="button"
              class="btn"
              disabled={!reviewed}
              onclick={async () => {
                if (attachment && reviewed)
                  message = (await copyImage(attachment))
                    ? '이미지를 복사했어요. 메일에 붙여넣어 주세요.'
                    : '복사를 지원하지 않아요. 내려받기를 이용해 주세요.';
              }}
            >
              이미지 복사
            </button>
            <button
              type="button"
              class="btn"
              onclick={() => {
                clear();
                message = '첨부를 제거했어요.';
              }}
            >
              첨부 제거
            </button>
          </div>
        {/if}
        <p role="status">{message}</p>
      </fieldset>
      <RequestComposer />
      <p class="cap muted">
        메일 링크는 화면 파일을 자동 첨부할 수 없어요. 내려받은 이미지를 메일에 직접 첨부해 주세요.
        자동 발송·외부 업로드는 없어요.
      </p>
    </div>
  </Modal>
{/if}

<style>
  .contact-float {
    position: fixed;
    z-index: 110;
    right: calc(12px + var(--safe-r));
    bottom: calc(12px + var(--safe-b));
    min-height: 44px;
    box-shadow: var(--frame);
  }
  @media (max-width: 719px) {
    .contact-float {
      bottom: calc(80px + var(--safe-b));
    }
  }
  :global(:root[data-modal]) .contact-float,
  :global(:root[data-typing]) .contact-float {
    bottom: calc(12px + var(--safe-b));
  }
  .contact-open {
    visibility: hidden;
  }
  :global(:root[data-contact-capture]) .contact-float,
  :global(:root[data-contact-capture] .backdrop:has(.contact-capture)) {
    visibility: hidden;
  }
  .contact-capture img {
    max-width: 100%;
    max-height: 320px;
    object-fit: contain;
  }
  fieldset {
    min-width: 0;
    padding: 9px;
  }
  @media print {
    .contact-float {
      display: none;
    }
  }
</style>
