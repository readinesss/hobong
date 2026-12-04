<script lang="ts">
  import { prefs } from '../../lib/app/prefs.svelte.ts';
  import { NAMES, PERSONALITY_NAMES } from '../../lib/character/nest.ts';
  import { hatchlingColors } from '../../lib/character/lineage.ts';
  import { resolveLook } from '../../lib/character/look.ts';
  import { characterRules } from '../../lib/character/rules.ts';
  import { defaultLook } from '../../lib/store/defaults.ts';
  import Sprite from '../../lib/ui/Sprite.svelte';

  const family = $derived((prefs.value.nest?.lineage ?? []).slice(-3));
</script>

{#if family.length}
  <section class="stack" aria-label="함께 사는 가족">
    <p>함께 사는 가족 · 최근 {family.length}마리</p>
    <div class="row wrap">
      {#each family as child (child.id)}
        <div class="stack">
          <Sprite
            look={resolveLook(characterRules, 'chick', 1, 'off', {
              ...defaultLook(),
              ...hatchlingColors(child.bodyTheme, child.inherited),
            })}
            scale={1}
            animate={false}
            pose={{ smile: child.inherited === 'lively' }}
            label={NAMES[child.theme] + ' 가족 솜봉이'}
          />
          <p class="cap">{NAMES[child.theme]} · {child.generation}세대</p>
          <p class="cap">{PERSONALITY_NAMES[child.inherited]}</p>
        </div>
      {/each}
    </div>
    <p class="cap muted">전체 가족 기록은 둥지의 개체별 계보에서 볼 수 있어요.</p>
  </section>
{/if}
