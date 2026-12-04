<script lang="ts">
  import { clock } from '../../lib/app/clock.svelte.ts';
  import { familyAxes } from '../../lib/character/family-profile.ts';
  import {
    PLAY_STYLES,
    isPlayStyle,
    playMoment,
    playReply,
  } from '../../lib/character/play-style.ts';
  import { lifeForm, type CareAction } from '../../lib/character/life.ts';
  import { prefs } from '../../lib/app/prefs.svelte.ts';
  import { NAMES, PERSONALITY_NAMES } from '../../lib/character/nest.ts';
  import { hatchlingColors } from '../../lib/character/lineage.ts';
  import { resolveLook } from '../../lib/character/look.ts';
  import { characterRules } from '../../lib/character/rules.ts';
  import { defaultLook } from '../../lib/store/defaults.ts';
  import Sprite from '../../lib/ui/Sprite.svelte';

  const all = $derived(prefs.value.nest?.lineage ?? []);
  const featured = $derived(prefs.value.nest?.featuredChild);
  const family = $derived(
    featured
      ? [
          ...all.filter((child) => child.id === featured),
          ...all.filter((child) => child.id !== featured).slice(-2),
        ]
      : all.slice(-3),
  );
  const active = $derived(all.find((child) => child.id === featured));
  const profile = $derived(
    active ? (prefs.value.nest?.familyProfiles?.[active.id] ?? { name: '', memories: [] }) : null,
  );
  const axes = $derived(profile ? familyAxes(profile, clock.today) : null);
  let reply = $state('');
  function rename(name: string) {
    if (active) prefs.changeNest({ kind: 'familyName', id: active.id, name });
  }
  function selectStyle(value: string) {
    if (active)
      prefs.changeNest({
        kind: 'familyStyle',
        id: active.id,
        value: isPlayStyle(value) ? value : null,
      });
  }
  function care(action: CareAction) {
    if (!active) return;
    const result = prefs.changeNest({
      kind: 'familyCare',
      id: active.id,
      day: clock.today,
      action,
    });
    reply = result.applied
      ? axes?.style
        ? playReply(axes.style, action)
        : '작은 추억을 함께 남겼어요!'
      : '오늘의 추억은 이미 있거나 기록 한도에 도달했어요. 함께하는 시간은 언제나 좋아요!';
  }
</script>

{#if family.length}
  <section class="stack" aria-label="함께 사는 가족">
    <p>함께 사는 가족 · 최근 {family.length}마리</p>
    <div class="row wrap">
      {#each family as child (child.id)}
        {@const record = prefs.value.nest?.familyProfiles?.[child.id]}
        <div class="stack">
          <Sprite
            look={resolveLook(
              characterRules,
              lifeForm(Math.max(1, record?.memories.length ?? 0)),
              1,
              'off',
              {
                ...defaultLook(),
                ...hatchlingColors(child.bodyTheme, child.inherited),
              },
            )}
            scale={1}
            animate={false}
            pose={{ smile: child.inherited === 'lively' }}
            label={NAMES[child.theme] + ' 가족 솜봉이'}
          />
          <p class="cap">{record?.name || NAMES[child.theme]} · {child.generation}세대</p>
          <p class="cap">{PERSONALITY_NAMES[child.inherited]}</p>
        </div>
      {/each}
    </div>
    <label class="stack">
      홈에서 함께할 가족
      <select
        class="input"
        value={featured ?? ''}
        onchange={(event) => {
          reply = '';
          prefs.changeNest({ kind: 'featureChild', id: event.currentTarget.value || null });
        }}
      >
        <option value="">최근 가족 보기</option>
        {#each all as child, index (child.id)}
          <option value={child.id}>
            {index + 1}번 · {prefs.value.nest?.familyProfiles?.[child.id]?.name ||
              NAMES[child.theme]}
          </option>
        {/each}
      </select>
    </label>
    {#if active && profile && axes}
      {#key active.id}
        <div class="stack">
          <label class="stack">
            가족 이름
            <input
              class="input"
              maxlength="24"
              value={profile.name}
              onchange={(event) => rename(event.currentTarget.value)}
            />
          </label>
          <label class="stack">
            가족의 시작 성향
            <select
              class="input"
              value={profile.style ?? ''}
              onchange={(event) => selectStyle(event.currentTarget.value)}
            >
              <option value="">추억에서 발견하기</option>
              {#each PLAY_STYLES as style (style)}<option value={style}>{style}</option>{/each}
            </select>
          </label>
          <p>가족 성향: {axes.style ?? '발견 중'} · 교감 {profile.memories.length}일</p>
          {#if axes.style}<p class="cap">
              {playMoment(axes.style, clock.now.getHours()).line}
            </p>{/if}
          {#each ['E / I', 'S / N', 'T / F', 'J / P'] as axis, i (i)}
            <p class="cap">{axis} · {axes.scores[i] ?? 0}</p>
          {/each}
          <div class="btn-row wrap">
            <button class="btn small" type="button" onclick={() => care('care')}>가족 교감</button>
            <button class="btn small" type="button" onclick={() => care('rest')}>가족 휴식</button>
            <button class="btn small" type="button" onclick={() => care('learn')}>가족 학습</button>
            <button class="btn small" type="button" onclick={() => care('play')}>가족 놀이</button>
          </div>
          {#if reply}<p class="cap" role="status">{reply}</p>{/if}
          <p class="cap muted">
            개체마다 하루 한 번, 최대 365일의 추억을 기록해요. 최근 30개 기록으로 놀이 성향이 자라며
            실제 인사정보와 무관해요.
          </p>
          {#if prefs.saveState !== 'saved'}
            <p class="cap muted">기록이 아직 저장되지 않았어요.</p>
          {/if}
        </div>
      {/key}
    {/if}
    <p class="cap muted">전체 가족 기록은 둥지의 개체별 계보에서 볼 수 있어요.</p>
  </section>
{/if}
