<script lang="ts">
  import Money from '../../lib/ui/Money.svelte';
  import { cite } from '../../lib/app/cite.ts';
  import { rulesFor } from '../../lib/rules/index.ts';
  import {
    TECH_ALLOWANCE_SOURCE,
    technologyCeiling,
    insuranceReference,
    type CertLevel,
    type Eligibility,
  } from '../../lib/store/payroll.ts';

  let rank = $state<number | undefined>();
  let eligible = $state<Eligibility>('unknown');
  let cert = $state<CertLevel>('unknown');
  let pension = $state<number | undefined>();
  let health = $state<number | undefined>();
  let year = $state(2026);
  const tech = $derived(technologyCeiling(rank ?? 0, eligible, cert));
  const insurance = $derived(insuranceReference(year, pension ?? null, health ?? null));
</script>

<details class="stack">
  <summary>기술정보수당 상한 참고</summary>
  <p class="cap muted">
    {cite(rulesFor(2026).laws, TECH_ALLOWANCE_SOURCE)} · 2026년 9월 29일 개정 판본. 지급대상 1)~6) 중
    숫자 계급 일반직의 단순 상한만 보여 줘요. 자격증만으로 지급 자격을 판단하지 않아요.
  </p>
  <label class="stack">
    기관 확인 지급 대상
    <select class="input" bind:value={eligible}>
      <option value="unknown">미확인</option>
      <option value="yes">지급 대상 확인</option>
      <option value="no">해당 없음 확인</option>
    </select>
  </label>
  <label class="stack">
    일반직 계급 (숫자)
    <input class="input" type="number" min="1" max="9" bind:value={rank} />
  </label>
  <label class="stack">
    기관이 확인한 가산 대상 자격 종류
    <select class="input" bind:value={cert}>
      <option value="unknown">미확인</option>
      <option value="none">해당 없음</option>
      <option value="professional">기술사</option>
      <option value="masterEngineer">기능장</option>
      <option value="engineer">기사</option>
      <option value="industrial">산업기사</option>
    </select>
  </label>
  <p>기술정보수당 월 상한: <Money value={tech.base} precision={4} /></p>
  <p>자격 가산금 월 상한: <Money value={tech.addition} precision={4} /></p>
  <p class="cap muted">
    여러 자격증을 중복 합산하지 않아요. 기관 지급액, 별도 가산, 감액, 중복 제한은 따로 확인해
    주세요. 실제 명세에 자동 반영하지 않아요.
  </p>
</details>
<details class="stack">
  <summary>연금·건강보험 산식 참고</summary>
  <p class="cap muted">
    2026년 요율만 지원해요. 가입 여부·상하한·절사·정산 전 산식 참고이며 실제 공제액과 달라질 수
    있어요.
  </p>
  <label class="stack">
    적용 연도
    <input class="input" type="number" bind:value={year} />
  </label>
  <label class="stack">
    공무원연금 가입자의 확인된 기준소득월액 (원)
    <input class="input" type="number" min="1" bind:value={pension} />
  </label>
  <label class="stack">
    건강보험 직장가입자의 확인된 보수월액 (원)
    <input class="input" type="number" min="1" bind:value={health} />
  </label>
  <p>일반기여금 (9%): <Money value={insurance.pension} precision={4} /></p>
  <p>건강보험 본인부담 (3.595%): <Money value={insurance.health} precision={4} /></p>
  <p>장기요양 본인부담 (0.4724%): <Money value={insurance.care} precision={4} /></p>
  <p class="cap muted">
    기준소득월액과 보수월액은 서로 다를 수 있어요. 실제 월 총보수로 대체하지 않아요.
  </p>
  <p class="cap muted">근거: 연금법 제67조 및 국민건강보험공단 2026년도 보험료율 인상 안내.</p>
</details>
