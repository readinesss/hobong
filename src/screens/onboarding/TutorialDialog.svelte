<script lang="ts">
  import { prefs } from '../../lib/app/prefs.svelte.ts';
  import Modal from '../../lib/ui/Modal.svelte';

  let { onclose, living = false }: { onclose: () => void; living?: boolean } = $props();
  let step = $state(0);
  const lessons = $derived(
    living
      ? [
          {
            title: '호봉이와 함께하기',
            body: '교감·휴식·학습·놀이로 하루 한 칸 성장해요. 쉬어도 기록은 사라지지 않아요.',
          },
          {
            title: '나의 일터',
            body: '근무조건 설정에서 실제 급여와 휴가 잔액을 기록해요. 모르는 값은 비워 둬도 돼요.',
          },
          {
            title: '개인별 보수',
            body: '보수명세의 지급·공제 항목을 기록하고 실제와 예상 기록을 나눠 볼 수 있어요.',
          },
          {
            title: '꾸미기와 둥지',
            body: '교감으로 얻은 장식을 배치하고 둥지에서 알을 품어 보세요.',
          },
          {
            title: '백업과 문의',
            body: '생활 기록 백업·관리에서 파일을 보관하고 개발자 요청을 작성할 수 있어요.',
          },
        ]
      : [
          {
            title: '나의 홈',
            body: '봉급·승급·정년·연가를 확인하고 생활 성장에서 호봉이와 놀아요.',
          },
          {
            title: '연가',
            body: '연가 화면에서 올해 부여시간과 사용 기록을 관리해요. 기관의 실제 기록과 대조해 주세요.',
          },
          {
            title: '지갑과 보수',
            body: '봉급 추정과 실제 지급·공제 명세는 별개예요. 개인별 보수명세에서 기록해요.',
          },
          { title: '업적과 꾸미기', body: '호봉이의 외형·둥지·도감과 생활 공간을 즐겨 보세요.' },
          {
            title: '설정과 백업',
            body: '시작 화면을 고르고 임용정보 및 생활 기록을 백업해요. 설정의 제안·문의에서 요청을 작성해요.',
          },
        ],
  );
  const lesson = $derived(lessons[step]);

  function finish(done: boolean) {
    if (prefs.value.tutorial !== 'done' || done) prefs.set({ tutorial: done ? 'done' : 'skipped' });
    onclose();
  }
</script>

<Modal title="호봉이 사용 안내" icon="icon-info" onclose={() => finish(false)}>
  <div class="stack wide">
    <p class="cap muted">안내 {step + 1}/{lessons.length}</p>
    {#if lesson}
      <h3>{lesson.title}</h3>
      <p>{lesson.body}</p>
    {/if}
    <p class="cap muted">건너뛰어도 성장이나 보상은 달라지지 않아요. 나중에 다시 볼 수 있어요.</p>
    <div class="btn-row wrap">
      <button type="button" class="btn" disabled={step === 0} onclick={() => (step -= 1)}>
        이전
      </button>
      {#if step < lessons.length - 1}
        <button type="button" class="btn primary" onclick={() => (step += 1)}>다음 안내</button>
      {:else}
        <button type="button" class="btn primary" onclick={() => finish(true)}>안내 마치기</button>
      {/if}
      <button type="button" class="btn" onclick={() => finish(false)}>안내 건너뛰기</button>
    </div>
  </div>
</Modal>
